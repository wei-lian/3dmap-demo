"""Bone heat on continuous parts, then joint envelopes and rigid corrections on the full guide."""
from collections import defaultdict
from math import dist
import bpy
from .skeleton import HEAD,META,DIGITS,select_only
from .pattern import HIP,KNEE,ANKLE,SHOULDER,ELBOW,WRIST,UNIT,fade
from .costume import digit


def heat(rig,objects):
    # Do not pass small disjoint ornaments to the Laplacian solver: they should
    # move rigidly, with no leakage to a nearby finger, chin or shoulder.
    sources=[ob for ob in objects if ob['binding'].split('.')[0] in ('spine','leg','sleeve','hand')
             and not ob.name.startswith('Suspender')]
    select_only(rig)
    for ob in sources:ob.select_set(True)
    result=bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    if 'FINISHED' not in result:raise ValueError('Blender bone heat operator failed')
    bpy.context.view_layer.update()
    maps={}
    for ob in sources:
        names={g.index:g.name[4:] for g in ob.vertex_groups if g.name.startswith('DEF-')}
        maps[ob.name]=[{names[g.group]:g.weight for g in v.groups if g.group in names and g.weight>1.e-6}
                       for v in ob.data.vertices]
    if not all(any(maps[ob.name]) for ob in sources):
        raise ValueError('Incomplete heat solve '+str({k:sum(map(bool,v)) for k,v in maps.items()}))
    return maps


def blend(a,b,u):
    if u<=0:return a
    if u>=1:return b
    out=defaultdict(float)
    for n,value in a.items():out[n]+=value*(1-u)
    for n,value in b.items():out[n]+=value*u
    return out


def fade_between(x,start,end):
    return fade((x-start)/(end-start))


def chain(t,keys,cuts):
    for i,(k,half) in enumerate(cuts):
        if t<=k+half:
            return blend({keys[i]:1.},{keys[i+1]:1.},fade_between(t,k-half,k+half))
    return {keys[-1]:1.}


def along(p,start,end):
    return sum((c-a)*(b-a) for c,a,b in zip(p,start,end))/dist(start,end)


def weighting(name,key,x,y,z):
    if key=='head':
        if name=='Mantle' or name.startswith(('Flyaways.','Ribbons of hair.')):
            lower=blend({'hair_fall.R':1.},{'hair_fall.L':1.},fade_between(x,-7.,7.))
            return blend({HEAD:1.},lower,fade_between(y,53.,26.))
        return {HEAD:1.}
    if key=='neck':
        return chain(y,['spine.003','spine.004','spine.005',HEAD],[(37.95,.6),(39.03,.46),(40.19,.62)])
    if key in ('spine','chest','belt','skirt'):
        trunk=chain(y,['spine','spine.001','spine.002','spine.003'],[(28.6,1.37),(31.51,1.52),(34.83,1.44)])
        if key=='skirt':
            def section(s):
                return blend({'hem_back.'+s:1.},{'hem_front.'+s:1.},fade_between(z,-5.,5.))
            panels=blend(section('R'),section('L'),fade_between(x,-5.,5.))
            follow={'thigh.L' if x>0 else 'thigh.R':1.}
            panels=blend(panels,follow,.115*fade_between(abs(x),1.6,7.3))
            return blend(trunk,panels,fade_between(y,29.46,19.5))
        if name=='Lining':
            thigh=blend({'thigh.R':1.},{'thigh.L':1.},fade_between(x,-3.8,3.8))
            return blend(trunk,thigh,.45*fade_between(y,27.,22.85))
        return trunk
    kind,side=key.split('.')
    s=1 if side=='L' else -1
    suffix='.'+side
    if kind in ('leg','shin'):
        lower=chain(HIP-y,['thigh'+suffix,'thigh'+suffix+'.001','shin'+suffix,
                          'shin'+suffix+'.001','foot'+suffix],
                         [((HIP-KNEE)/2,2.48),(HIP-KNEE,3.98),(HIP-(KNEE+ANKLE)/2,2.),
                          (HIP-ANKLE,1.15)])
        return blend(lower,{'spine':1.},.6*fade_between(y,24.2,27.4))
    if kind=='foot':return blend({key:1.},{'toe'+suffix:1.},fade_between(z,2.4,4.95))
    p=(s*x,y,z)
    if kind in ('sleeve','cuff','hand'):
        first=dist(SHOULDER,ELBOW)
        total=first+dist(WRIST,ELBOW)
        t=along(p,SHOULDER,WRIST)
        arm=chain(t,['upper_arm'+suffix,'upper_arm'+suffix+'.001','forearm'+suffix,
                     'forearm'+suffix+'.001','hand'+suffix],
                    [(first/2,1.32),(first,3.35),((first+total)/2,1.26),(total,1.42)])
        if kind=='cuff':
            return blend({'forearm'+suffix+'.001':1.},{'hand'+suffix:1.},.26*fade_between(t,total-1.1,total+.42))
        if kind=='hand':return blend(arm,{key:1.},.76+.24*fade_between(t,total-1.03,total+.39))
        # Share the upper cap with the thorax so the entire shoulder does not
        # pivot into the character's broad cheek when the clavicle is lifted.
        base=blend({'shoulder'+suffix:1.},{'spine.003':1.},.57*fade_between(y,35.8,39.))
        return blend(base,arm,fade_between(t,-2.22,2.68))
    if kind in DIGITS:
        i=DIGITS.index(kind)
        row=digit(1,i)
        j=[row[n][:3] for n in ((0,1,2,4) if not i else (0,2,3,5))]
        t=along(p,j[0],j[-1])
        middle=[along(q,j[0],j[-1]) for q in j]
        return chain(t,['hand'+suffix]+[kind+f'.0{n}'+suffix for n in range(1,4)],
                     [(.067,.34),(middle[1],.472),(middle[2],.39)])
    raise ValueError('No weighting rule for '+name)


def bind(scene,rig):
    pieces=[ob for ob in scene.objects if ob.get('blue_guide')]
    original=heat(rig,pieces)
    report={'rig':rig.name,'metarig':META,'generator':'Rigify','bones':len(rig.data.bones),
            'heat_method':'ARMATURE_AUTO','automatic':{},'corrected':{},'vertices':0,
            'blended_heat_vertices':0,'deformers':[b.name for b in rig.data.bones if b.use_deform],
            'max_error':0.,'max_influences':0,'missing':0,'actions':len(bpy.data.actions)}
    for ob in pieces:
        mat=ob.matrix_world.copy()
        key=ob['binding']
        raw=original.get(ob.name)
        if raw:
            report['automatic'][ob.name]={'weighted':sum(map(bool,raw)),'vertices':len(raw),
                'groups':len(set(n for w in raw for n in w))}
        ob.parent=rig
        ob.matrix_world=mat
        mod=next((mod for mod in ob.modifiers if mod.type=='ARMATURE'),None)
        if mod is None:mod=ob.modifiers.new('Rigify deformation','ARMATURE')
        mod.object=rig
        mod.use_deform_preserve_volume=True
        mod.use_bone_envelopes=False
        mod.use_vertex_groups=True
        ob.vertex_groups.clear()
        buckets=defaultdict(list)
        for v in ob.data.vertices:
            coords=mat@v.co
            weights=weighting(ob.name,key,coords.x/UNIT,coords.z/UNIT,-coords.y/UNIT)
            # Keep the heat solution inside the relevant joint pair only.
            if raw and len(weights)>1:
                local={n:raw[v.index][n] for n in weights if n in raw[v.index]}
                mass=sum(local.values())
                if mass>.18:
                    weights=blend(weights,{n:w/mass for n,w in local.items()},.135)
                    report['blended_heat_vertices']+=1
            weights=dict(sorted(weights.items(),key=lambda it:-it[1])[:4])
            weights={n:w for n,w in weights.items() if w>.00025}
            norm=sum(weights.values())
            if norm<=0:raise ValueError((ob.name,v.index,'unweighted'))
            for n,value in weights.items():buckets['DEF-'+n,value/norm].append(v.index)
        groups={}
        for (name,w),indices in buckets.items():
            if name not in report['deformers']:raise ValueError((ob.name,'unknown group',name))
            if name not in groups:groups[name]=ob.vertex_groups.new(name=name)
            groups[name].add(indices,w,'REPLACE')
        report['corrected'][ob.name]=list(groups)
        for v in ob.data.vertices:
            report['vertices']+=1
            n=len(v.groups)
            if not n:report['missing']+=1
            report['max_influences']=max(report['max_influences'],n)
            report['max_error']=max(report['max_error'],abs(sum(g.weight for g in v.groups)-1))
    if report['missing'] or report['max_error']>2.e-6 or report['max_influences']>4:
        raise ValueError('Weights failed the post-bind check')
    select_only(rig)
    from .pose_check import preflight
    preflight(scene)
    # Keep the default view clean. The armature can be selected from 00 Rigify.
    rig.select_set(False)
    rig.show_in_front=True
    bpy.context.view_layer.update()
    return report
