"""Retarget the illustrated head, hands and blue dress to the campus wardrobe.
Run from blender-workflow/scripts with python -m blue_guide.campus.
"""
from .campus_mesh import (template,images,mapping,mesh,write,append,deepcopy,ROOT,SOURCE)
from .design import model
from .wardrobe import dress
from .pattern import fade,WRIST
from .campus_mesh import array
import numpy as np


def seamless(doc,blob,nodes,parts,uv):
    """Bind the old pivots to continuous sleeves and legs instead of splitting at the bends."""
    joints=['Hips','Body']+[n+k for k in ('L','R') for n in ('Arm','Forearm','Hand','Thigh','Shin','Shoe')]
    ids=[doc['nodes'].index(nodes[k]) for k in joints]
    parents={j:i for i,n in enumerate(doc['nodes']) for j in n.get('children',[])}
    def pivot(i):
        p=np.array(doc['nodes'][i].get('translation',[0.,0.,0.]))
        return p+pivot(parents[i]) if i in parents else p
    rest={k:pivot(i) for k,i in zip(joints,ids)}
    matrices=[]
    for key in joints:
        m=np.eye(4)
        m[:3,3]=-rest[key]
        matrices.append(m.T.reshape(-1))
    doc['skins']=[{'name':'Guide | continuous joints','joints':ids,'skeleton':ids[0],
                   'inverseBindMatrices':array(doc,blob,matrices,'MAT4')}]
    primitives=[]
    for s,k in ((1,'L'),(-1,'R')):
        for j in ('Arm','Forearm','Thigh','Shin'):nodes[j+k].pop('mesh')
        shoulder,elbow,wrist,thigh,knee,ankle=[rest[n+k] for n in ('Arm','Forearm','Hand','Thigh','Shin','Shoe')]
        def arm(x,y,z):
            along=.725*(s*x-6.44)-.688*(y-37.18)
            across=.688*(s*x-6.44)+.725*(y-37.18)
            t=along/15.35
            u=shoulder+(wrist-shoulder)*t
            return (u[0]+s*across*.0166,u[1],.0161*z)
        def arm_w(x,y,z):
            mix=fade(.5+(elbow[1]-y)/.135)
            chest=.53*fade((y-shoulder[1]+.014)/.048)*fade((.151-abs(x))/.053)
            return ([joints.index('Arm'+k),joints.index('Forearm'+k),1,0],
                    [(1.-chest)*(1-mix),(1.-chest)*mix,chest,0.])
        def leg(x,y,z):
            if y>14.4:
                t=(y-14.4)/11.8
                h=knee[1]+t*(thigh[1]-knee[1])
                mid=4.55-.78*t
            else:
                t=(y-4.78)/9.62
                h=ankle[1]+t*(knee[1]-ankle[1])
                mid=5.51-.96*t
            return (thigh[0]+(x-mid*s)*.0166,h,z*.0165)
        def leg_w(x,y,z):
            mix=fade(.5+(knee[1]-y)/.138)
            return ([joints.index('Thigh'+k),joints.index('Shin'+k),0,0],[1.-mix,mix,0.,0.])
        primitives.append(mesh(doc,blob,parts,uv,['Sleeve.'+k,'Cuff.'+k],arm,'Stitches',skin=arm_w))
        primitives.append(mesh(doc,blob,parts,uv,['Leg.'+k],leg,'Skin',skin=leg_w))
        primitives.append(mesh(doc,blob,parts,uv,['Sock.'+k],leg,'Stitches',skin=leg_w))
    idx=append(doc['meshes'],{'name':'Continuous cloth and legs','primitives':primitives})
    index=append(doc['nodes'],{'name':'Guide limbs','skin':0,'mesh':idx})
    doc['scenes'][0]['nodes'].append(index)
    keep=sorted(set(n['mesh'] for n in doc['nodes'] if 'mesh' in n))
    doc['meshes']=[doc['meshes'][key] for key in keep]
    for n in doc['nodes']:
        if 'mesh' in n:n['mesh']=keep.index(n['mesh'])


def assemble():
    doc,blob=template()
    images(doc,blob)
    parts=model()
    uv=mapping(parts)
    nodes={o['name']:o for o in doc['nodes']}
    def swap(name,group,material,project,pleat=False):
        node=nodes[name]
        origin=node.get('translation',[0.,0.,0.]) if name in ('Eyes','Hair','Tail') else [0.,0.,0.]
        def coord(x,y,z):
            p=project(x,y,z)
            return tuple(a-b for a,b in zip(p,origin))
        primitive=mesh(doc,blob,parts,uv,group,coord,material,pleat)
        doc['meshes'][node['mesh']]['primitives']=[primitive]

    # The campus torso is slightly taller than the study. Match its neck joint;
    # retain the original eye level used by the first-person controller.
    def head(x,y,z):return (.01563*x,.01518*(y-39.54)-.026,.01548*z)
    def hair(x,y,z):
        xx,h,d=head(x,y,z)
        return xx,h,d-.073*fade((52.-y)/15.)
    swap('Head',['Face','Ear.L','Ear.R','Brow.L','Brow.R','Mouth'],'Skin',head)
    swap('Eyes',[key for key in parts if key.startswith(('Eyes.','Lashes.','Spark.'))],'Eyes',head)
    swap('Glasses',['Glasses','Temple.L','Temple.R'],'Frame',head)
    swap('Whale',['Crown','Fin.L','Fin.R','Whale smile'],'Marine',head)
    swap('Tail',['Tail peduncle','Fluke.L','Fluke.R'],'Marine',head)
    swap('Fringe',['Bangs','Fringe.R','Fringe.L','Crown hair'],'Silk',head)
    swap('Hair',[key for key in parts if key.startswith(('Flyaways.','Mantle','Ribbons of hair.'))],'Silk',hair)
    # Retain the supplied game clips. The eyelid node has an independent scale channel.
    nodes['Blink']['translation']=[0.,head(0.,52.08,0.)[1],.211]
    for name in ('StarPin','CoralBow'):nodes[name]['translation']=[-.002,.063,-.015]
    for s,side in ((1,'L'),(-1,'R')):
        def palm(x,y,z):
            a,b=x*s-WRIST[0],y-WRIST[1]
            u=.721*a-.68*b
            v=.68*a+.721*b
            return (-s*(z-WRIST[2]-.15*u)*.0147,-u*.0131,.0134*v)
        swap('Hand'+side,[name+'.'+side for name in ('Palm','thumb','f_index','f_middle','f_ring','f_pinky')],'Skin',palm)

    # New indigo pinafore. A separate skirt keeps the existing gradient outfit
    # available. Both use exactly the same distance-driven stride channel.
    def straps(x,y,z):
        h=(y-30.91)*.0232
        return .0195*x,h,.0192*z
    # Separate the two tailored blouse patterns. The old vest and kerchief fit the
    # narrower collar, the new shoulder straps follow the sculpted white shirt.
    body=nodes['Body']
    for label,uniform in [('Undershirt','ribbon sport'),('BroadCollar','sailor')]:
        part={'name':label,'extras':{'uniform':uniform},'mesh':body['mesh']}
        if label=='Undershirt':part['scale']=[.00001]*3
        else:part['mesh']=append(doc['meshes'],{'name':label})
        nodes[label]=part
        body['children'].append(append(doc['nodes'],part))
    del body['mesh']
    swap('BroadCollar',['Blouse','Collar','Neck'],'Stitches',straps)
    swap('Braces',['Suspender.L','Suspender.R','Waistband'],'Stitches',straps)
    old=nodes['Skirt']
    old['extras']['uniform']='ribbon'
    old['scale']=[.00001]*3
    clone=deepcopy(old)
    del clone['scale']
    clone['name']='Indigo'
    clone['extras']={'uniform':'sailor','joint':clone['name']}
    doc['meshes'][old['mesh']].pop('weights',None)
    geo=deepcopy(doc['meshes'][old['mesh']])
    geo['name']=clone['name']
    clone['mesh']=append(doc['meshes'],geo)
    index=append(doc['nodes'],clone)
    nodes['Hips']['children'].append(index)
    nodes[clone['name']]=clone
    swap('Indigo',['Box pleats'],'Stitches',
         lambda x,y,z:(x*(.0142+.0051*fade((y-24.)/6)),(y-25.05)*.0142,z*(.0147+.0039*fade((y-24.)/6))),True)
    for clip in doc['animations']:
        for channel in list(clip['channels']):
            if doc['nodes'][channel['target']['node']] is old:
                item=deepcopy(channel)
                item['target']['node']=index
                clip['channels'].append(item)
    for node in doc['nodes']:
        info=node.get('extras',{})
        if 'uniform' in info:
            if info['uniform']=='sailor':node.pop('scale',None)
            else:node['scale']=[.00001]*3
    seamless(doc,blob,nodes,parts,uv)
    nodes['Hips']['extras'].update(eye=.824,height=1.418,illustration='Blue guide v005')
    doc['asset']['generator']='Campus | Illustrated guide'
    doc['asset']['extras']={'motionTemplate':SOURCE}
    dress(doc,blob,'whale')
    write(doc,blob,ROOT/'caches/blue-guide/campus/whale-kit.glb')


if __name__=='__main__':assemble()
