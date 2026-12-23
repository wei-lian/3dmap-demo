"""Transient pose validation after a fresh reload. Never creates keyframes or actions."""
from math import radians
import bpy
import numpy as np
from mathutils import Quaternion,Matrix,Vector
from mathutils.bvhtree import BVHTree
from .skeleton import RIG,DIGITS,SIDES
from .pattern import ELBOW,WRIST,SHOULDER,oriented
from .studio import world

SAMPLES=[
    ('01 Turn','Front','turn'),('02 Lift','Quarter','lift'),('03 Reach','Left','reach'),
    ('04 Fingers','Front','fingers'),('05 Knee','Quarter','knee'),('06 Step','Left','step'),
    ('07 Shoulders','Back angle','shoulders'),('08 Balance','Front','balance')]


def rotate(rig,name,x=0,y=0,z=0):
    delta=(Quaternion((0,0,1),radians(z))@Quaternion((0,1,0),radians(y))@
           Quaternion((1,0,0),radians(x)))
    relative(rig,name,delta)


def relative(rig,name,delta):
    pb=rig.pose.bones[name]
    basis=pb.bone.matrix_local.to_quaternion()
    pb.rotation_mode='QUATERNION'
    pb.rotation_quaternion=basis.inverted()@delta@basis


def palms_up(rig,single=False):
    # Test the characteristic open hands from the reference, without facial animation.
    for s,k in SIDES:
        a,b,c=[world(oriented(point,s)) for point in (SHOULDER,ELBOW,WRIST)]
        if single and s<0:continue
        u=Vector((5.93,-4.98,-2.11)) if single else Vector((4.07*s,-5.94,-3.14))
        v=Vector((3.62,-5.39,4.21)) if single else Vector((2.35*s,-5.62,4.71))
        upper=(b-a).rotation_difference(u)
        lower=(upper@(c-b)).rotation_difference(v)@upper
        palm=Quaternion((0,1,0),radians(-s*(106 if single else 126)))
        if single:palm=Quaternion((0,0,1),radians(29))@palm
        relative(rig,'upper_arm_fk.'+k,upper)
        relative(rig,'forearm_fk.'+k,upper.inverted()@lower)
        relative(rig,'hand_fk.'+k,lower.inverted()@palm)


def flex(rig,side,degrees):
    for i,name in enumerate(DIGITS):
        for j,split in enumerate((.57,1.,.67),1):
            pb=rig.pose.bones[f'{name}.0{j}.'+side]
            pb.rotation_mode='QUATERNION'
            pb.rotation_quaternion=Quaternion((1,0,0),radians(degrees*split*(.51 if not i else 1.)))


def place(rig,sample):
    def turn(name,*args):
        rotate(rig,name,*args)
    if sample=='turn':
        turn('neck',0,-2,5)
        turn('head',2,-5,14)
    if sample=='lift':
        palms_up(rig,True)
        turn('head',0,3,11)
        flex(rig,'R',22)
    if sample=='reach':
        for s,k in SIDES:
            turn('upper_arm_fk.'+k,-38,-s*2,-s*37)
            turn('forearm_fk.'+k,-23,-s*28,-s*13)
            turn('hand_fk.'+k,-10,s*11)
        turn('head',6)
    if sample=='fingers':
        flex(rig,'R',44)
        flex(rig,'L',22)
        for s,k in SIDES:
            turn('upper_arm_fk.'+k,-16,-s*21)
            turn('forearm_fk.'+k,-21,-s*16)
            turn('hand_fk.'+k,-s*12,-s*12)
    if sample in ('knee','step','balance'):
        k='R' if sample=='balance' else 'L'
        a,b=(-41,72) if sample=='knee' else ((-28,39) if sample=='step' else (-25,38))
        turn('thigh_fk.'+k,a,-6 if k=='L' else 8)
        turn('shin_fk.'+k,b)
        turn('foot_fk.'+k,-a-b+6)
        turn('hem_front.'+k,a*.33)
        turn('hem_back.'+k,6)
        if sample=='step':
            turn('upper_arm_fk.R',-20,5,-3)
            turn('forearm_fk.R',-22,-3,11)
            turn('head',3,0,8)
    if sample=='shoulders':
        turn('chest',1.,0,-12)
        turn('head',0,0,-15)
        turn('shoulder.R',0,6,4)
        turn('upper_arm_fk.R',-11,19,5)
        turn('forearm_fk.R',-22,34)
        turn('hair_fall.L',5,6,-3)
        turn('hair_fall.R',3,3,1)
    if sample=='balance':
        palms_up(rig)
        turn('head',0,-5,-3)


def vertices(ob):
    pt=np.empty(3*len(ob.data.vertices),np.float32)
    ob.data.vertices.foreach_get('co',pt)
    m=np.array(ob.matrix_world)
    return pt.reshape(-1,3)@m[:3,:3].T+m[:3,3]


def verify(scene,sample):
    deps=bpy.context.evaluated_depsgraph_get()
    coords={}
    trees={}
    stretch={}
    delta={}
    for ob in scene.objects:
        if not ob.get('blue_guide'):continue
        p=vertices(ob)
        q=coords[ob.name]=vertices(ob.evaluated_get(deps))
        if not np.all(np.isfinite(q)) or p.shape!=q.shape:raise ValueError('Invalid pose: '+ob.name)
        delta[ob.name]=float(np.sqrt(((q-p)**2).sum(axis=1)).max())
        if ob['binding']=='head' and ob.name not in ('Mantle','Flyaways.L','Flyaways.R'):continue
        ids=np.empty(len(ob.data.edges)*2,dtype=np.int32)
        ob.data.edges.foreach_get('vertices',ids)
        a,b=ids.reshape(-1,2).T
        ratio=np.sqrt(((q[a]-q[b])**2).sum(axis=1)/((p[a]-p[b])**2).sum(axis=1))
        stretch[ob.name]=[round(float(v),4) for v in np.percentile(ratio,[0,1,99,100])]
    def tree(name):
        if name not in trees:
            triangles=scene.objects[name].data.loop_triangles
            trees[name]=BVHTree.FromPolygons(coords[name].tolist(),[f.vertices[:] for f in triangles],all_triangles=True)
        return trees[name]
    def overlap(a,b):return len(tree(a).overlap(tree(b)))
    contacts={}
    intersections={}
    for s,k in SIDES:
        d='.'+k
        for a,b in [('Blouse','Sleeve'+d),('Sleeve'+d,'Cuff'+d),('Cuff'+d,'Palm'+d),
                    ('Shoe'+d,'Sock'+d),('Sock'+d,'Leg'+d),('Waistband','Suspender'+d),
                    *(('Palm'+d,n+d) for n in DIGITS)]:
            contacts[a+'/'+b]=overlap(a,b)
        for a in ['Leg'+d,'Sock'+d,'Palm'+d,'Sleeve'+d]:
            intersections[a+'/skirt']=overlap(a,'Box pleats')
        for a in ['Palm'+d,'Cuff'+d,'Sleeve'+d]:
            intersections[a+'/hair']=overlap(a,'Mantle')+overlap(a,'Flyaways'+d)
        intersections['Sleeve'+d+'/face']=overlap('Sleeve'+d,'Face')
        for other in ('Face','Fringe'+d,'Glasses','Mantle'):
            intersections['hand'+d+'/'+other]=sum(overlap(f+d,other) for f in ['Palm','Cuff',*DIGITS])
        for part in ['Shoe','Sock','Leg']:
            intersections[part+' pair']=overlap(part+'.L',part+'.R')
    intersections['skirt/hair']=overlap('Box pleats','Mantle')
    intersections['skirt/lining']=overlap('Box pleats','Lining')
    loops=scene.objects['Box pleats'].data.loop_triangles
    ids=[set(t.vertices[:]) for t in loops]
    pairs=tree('Box pleats').overlap(tree('Box pleats'))
    intersections['skirt/self']=sum(1 for i,j in pairs if i<j and ids[i].isdisjoint(ids[j]))
    if bpy.data.actions:raise ValueError('Pose test should not create actions')
    return {'sample':sample or 'neutral','largest_offset_m':round(max(delta.values()),6),
            'floor_m':{k:round(float(coords['Shoe.'+k][:,2].min()),6) for _,k in SIDES},
            'edge_ratios_min_p01_p99_max':stretch,'contacts':contacts,'overlap_faces':intersections,
            'moved_mm':{k:round(v*1000.,2) for k,v in delta.items() if v>1.e-5}}


def apply_pose(scene,sample):
    if 'rigify' not in bpy.context.preferences.addons:bpy.ops.preferences.addon_enable(module='rigify')
    rig=scene.objects[RIG]
    for pb in rig.pose.bones:
        if not pb.name.startswith(('ORG-','MCH-','DEF-')):pb.matrix_basis=Matrix.Identity(4)
    place(rig,sample)
    rig.update_tag()
    bpy.context.view_layer.update()
    result=verify(scene,sample)
    if sample is None:
        if result['largest_offset_m']>.000025:raise ValueError('Rest pose drift')
        if scene.objects[rig['metarig']].data.rigify_target_rig!=rig:
            raise ValueError('No editable Rigify metarig')
        for ob in scene.objects:
            if not ob.get('blue_guide'):continue
            mods=[m.object for m in ob.modifiers if m.type=='ARMATURE']
            if mods!=[rig] or ob.parent!=rig or any(g.name not in rig.data.bones for g in ob.vertex_groups):
                raise ValueError('Invalid skin on '+ob.name)
            if any(abs(sum(g.weight for g in v.groups)-1)>2.e-6 for v in ob.data.vertices):
                raise ValueError('Weight normalization failed on '+ob.name)
        if sum(1 for b in rig.pose.bones if b.get('IK_FK')==1.)!=4:raise ValueError('Unexpected default IK')
        result['reloaded_rig_verified']=True
    return result


def preflight(scene):
    # Test the complete set before the first expensive Cycles image. Restore the artist's
    # rest-mode Euler/quaternion choices as well as all poses before saving the study.
    rig=scene.objects[RIG]
    defaults=[(p,p.rotation_mode,p.matrix_basis.copy()) for p in rig.pose.bones
              if not p.name.startswith(('DEF-','ORG-','MCH-'))]
    errors=[]
    try:
        for sample in (None,*(s for title,cam,s in SAMPLES)):
            stats=apply_pose(scene,sample)
            crossed={k:v for k,v in stats['overlap_faces'].items() if v}
            missing=[k for k,v in stats['contacts'].items() if not v]
            ranges=stats['edge_ratios_min_p01_p99_max']
            stress={k:v for k,v in ranges.items() if v[1]<.5 or v[2]>1.57}
            print('Fit test',sample,'collisions',crossed,'missing',missing,'stress',stress,flush=True)
            if crossed or missing or min(stats['floor_m'].values())<-.0003:errors.append(sample)
    finally:
        for p,mode,mat in defaults:
            p.rotation_mode=mode
            p.matrix_basis=mat
        rig.update_tag()
        bpy.context.view_layer.update()
    if errors:raise ValueError('Fit requires correction in '+str(errors))
