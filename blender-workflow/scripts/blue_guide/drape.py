"""Fit the mobile wardrobe to the original animated joint hierarchy. All lengths are metres."""
from math import sin,cos,pi
import numpy as np
from whale_mesh import Part,mix
from whale_family import pleats
from whale_body import skirt
from whale_proportions import SIZES
from .campus_mesh import normals,append,view,array

def rgb(values):
    color=np.asarray(values)
    return np.where(color<=.04045,color/12.92,((color+.055)/1.055)**2.4)


def packed(doc,blob,val,name,kind):
    data={'bufferView':view(doc,blob,val.tobytes()),'count':len(val),
          'type':'VEC4','componentType':kind}
    if name=='COLOR_0':data['normalized']=True
    doc['bufferViews'][data['bufferView']]['target']=34962
    return append(doc['accessors'],data)


def primitive(doc,blob,points,faces,colors):
    tri=np.asarray([(f[0],f[j],f[j+1]) for f in faces for j in range(1,len(f)-1)])
    p=np.asarray(points)
    color=np.column_stack([rgb(colors),np.ones(len(p))])
    attrs={'POSITION':array(doc,blob,p,'VEC3',True),
           'NORMAL':array(doc,blob,normals(p,tri),'VEC3'),
           'COLOR_0':packed(doc,blob,(color*65535).round().astype('<u2'),'COLOR_0',5123)}
    return {'attributes':attrs,'indices':array(doc,blob,tri.ravel(),'SCALAR')},tri


def lined(doc,blob,name,size):
    """The lining and the face need matching row counts. A long chord across the
    inner face could break through the skirt at the highest point of the step.
    """
    source=Part(name,pivot=(0,size.hip,0))
    child=size==SIZES['child']
    adult=size==SIZES['adult']
    n=96 if child else 120 if adult else 108
    if child:skirt(source)
    else:pleats(source,size,adult,name=='SkirtDark')
    assert len(source.points)==21*n+2
    outer=np.asarray(source.points[3*n:-2]).reshape(18,n,3)*size.scale
    inner=outer[::-1].copy()
    inner[:,:,(0,2)]*=.965
    inner[:,:,1]+=.0014
    geo=Part(name)
    color=np.asarray(source.colors[3*n:-2]).reshape(18,n,3)
    shade=np.broadcast_to(source.colors[0],color.shape)
    layers=np.concatenate([inner,outer])
    geo.rings([list(zip(row,map(tuple,dye))) for row,dye in zip(layers,np.concatenate([shade,color]))],caps=False)
    offset=len(geo.points)-n
    geo.faces.extend(((i-1)%n+offset,i+offset,i,(i-1)%n) for i in range(n))
    p,tri=primitive(doc,blob,geo.points,geo.faces,geo.colors)
    rest=layers.reshape(-1,3)
    pose=rest.copy()
    x,y,z=pose.T
    s=np.clip((.052-y)/(.052-y.min()),0.,1.)
    push=.098*s if child else np.minimum(.315,.063+np.maximum(0,-y)*1.44)
    weight=np.clip((.092-y)/.105,0.,1.)
    z+=np.where(z>0,push*weight*np.minimum(1.,z/.109),.13*z*s)
    y+=np.where(z>0,.023*s**2,0.)
    p['targets']=[{'POSITION':array(doc,blob,pose-rest,'VEC3',True),
                   'NORMAL':array(doc,blob,normals(pose,tri)-normals(rest,tri),'VEC3')}]
    return p


def mobile_rig(doc,blob,person):
    nodes={n['name']:n for n in doc['nodes']}
    if not doc.get('skins'):
        names=['Hips','Body']+[prefix+side for side in ('L','R')
                for prefix in ('Arm','Forearm','Hand','Thigh','Shin','Shoe')]
        parents={j:i for i,node in enumerate(doc['nodes']) for j in node.get('children',[])}
        def pivot(i):
            t=np.array(doc['nodes'][i].get('translation',[0.,0.,0.]))
            return t+pivot(parents[i]) if i in parents else t
        ids=[doc['nodes'].index(nodes[k]) for k in names]
        inverse=[]
        for i in ids:
            m=np.eye(4)
            m[:3,3]=-pivot(i)
            inverse.append(m.T.ravel())
        doc['skins']=[{'name':'Guides | tailoring','joints':ids,'skeleton':ids[0],
                       'inverseBindMatrices':array(doc,blob,inverse,'MAT4')}]
    names=[doc['nodes'][i]['name'] for i in doc['skins'][0]['joints']]
    size=SIZES['child' if person=='whale' else person.split('-')[-1]]
    return nodes,names,size


def skin(doc,blob,attrs,names,weights):
    ids=np.zeros((len(weights),4),np.uint8)
    mix=np.zeros((len(weights),4),'<f4')
    for i,row in enumerate(weights):
        for j,(bone,w) in enumerate(row.items()):
            if w>1.e-6:
                ids[i,j]=names.index(bone)
                mix[i,j]=w
    mix/=mix.sum(1,keepdims=True)
    attrs['JOINTS_0']=packed(doc,blob,ids,'JOINTS_0',5121)
    attrs['WEIGHTS_0']=array(doc,blob,mix,'VEC4')


def ease(t):
    t=max(0.,min(1.,t))
    return t*t*(3.-2.*t)


def long_sleeve(doc,blob,size,names,s,side):
    part=Part('Sleeve')
    r=.058 if size==SIZES['adult'] else .054
    rings=[]
    # One piece from the rolled cuff to the cap of the shoulder. Blend at the elbow
    # and carry the print across the bend without a ball-shaped intermediate joint.
    rows=[(-.035,.568),(-.027,.676),(-.016,.718),(.012,.721),(.027,.725),
          (.046,.707),(.05,.675),(.056,.678),(.064,.793),(.073,.849),
          (.092,.861),(.105,.836),(.135,.771),(.171,.815),(.22,.871),
          (.34,.923),(.37,.902),(.401,.934),(.421,.894),(.443,.876),
          (.465,.918),(.49,.926),(.516,.899),(.541,.868),(.573,.875),(.599,.908),
          (.628,.889),(.672,.921),(.734,.953),(.918,1.),(.976,1.009),(1.01,.966),
          (1.042,.844),(1.063,.632),(1.073,.371),(1.078,.078)]
    for i,(t,radius) in enumerate(rows):
        y=size.wrist+(size.shoulder-size.wrist)*t
        x=size.sleeve+.011*(1.-ease((y-size.elbow)/(size.shoulder-size.elbow)))-.024*ease((t-.91)/.17)
        z=.008*ease((size.elbow-y)/(size.elbow-size.wrist))
        ring=[]
        for j in range(28):
            a=j*2*pi/28
            ripple=.0014*cos(4*a+t*3)+.0008*sin(7*a-t*15)
            dy=.0033*cos(a+7*t)*ease((t-.05)/.16)*ease((1.07-t)/.16)
            c=mix('#c5d7f0','#ffffff',.43+.13*cos(3*a)+.19*t)
            if i<8:c='#a0bde6' if i in (4,5) else '#f9fbff'
            ring.append(((s*x+(r*radius+ripple)*sin(a),y+dy,z+(r*radius+ripple)*cos(a)),c))
        rings.append(ring)
    part.rings(rings)
    p,_=primitive(doc,blob,part.points,part.faces,part.colors)
    weights=[]
    for x,y,z in part.points:
        w=ease(.5+(size.elbow-y)/.177)
        chest=.65*ease((y-size.shoulder+.032)/.078)*ease((.058+size.sleeve-abs(x))/.09)
        weights.append({'Body':chest,'Arm'+side:(1.-chest)*(1.-w),'Forearm'+side:w})
    skin(doc,blob,p['attributes'],names,weights)
    return p


def apply_fit(doc,blob,person):
    nodes,names,size=mobile_rig(doc,blob,person)
    for name in ('Skirt','SkirtDark'):
        if name not in nodes:continue
        doc['meshes'][nodes[name]['mesh']]['primitives']=[lined(doc,blob,name,size)]
    if person=='whale':return
    for s,side in ((1,'L'),(-1,'R')):
        sleeve=long_sleeve(doc,blob,size,names,s,side)
        index=nodes['Arm'+side].pop('mesh')
        del nodes['Forearm'+side]['mesh']
        doc['meshes'][index]={'name':'Embroidered sleeve '+side,'primitives':[sleeve]}
        node={'name':'Sleeve'+side,'skin':0,'mesh':index}
        doc['scenes'][0]['nodes'].append(append(doc['nodes'],node))


def compact_meshes(doc):
    used=sorted({node['mesh'] for node in doc['nodes'] if 'mesh' in node})
    doc['meshes']=[doc['meshes'][n] for n in used]
    for node in doc['nodes']:
        if 'mesh' in node:node['mesh']=used.index(node['mesh'])
