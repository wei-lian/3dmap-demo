"""Add woven texture coordinates to the colour-only campus clothes.
The vertex-colour originals stay read-only. Keep each animation, including the sparse skirt shapes.
"""
from hashlib import sha256
from io import BytesIO
from functools import lru_cache
import json
import struct
from PIL import Image
import numpy as np
from .brocade import repeat,TAU
from .drape import apply_fit,compact_meshes,mobile_rig
from .tracksuit import track_fit
from .campus_mesh import ART,ROOT,view,append,array,write,deepcopy

STOCK={
    'whale-student':('campus-student_v002.glb','9865f0624649301006ec1637e8d10194a79c23d6315a3fce8aef4d3206429b93'),
    'whale-adult':('campus-adult_v003.glb','9697734343a337a6aac602bd3e791f2b3e8b06e48b02815f8a8e96e0272cccec')
}


def read_stock(key):
    file,digest=STOCK[key]
    src=(ART/file).read_bytes()
    if sha256(src).hexdigest()!=digest:raise ValueError('Changed stock geometry')
    n=struct.unpack_from('<I',src,12)[0]
    doc=json.loads(src[20:20+n])
    doc['asset']['extras']={'motionTemplate':digest}
    return doc,bytearray(src[28+n:])


def components(values,indices):
    # Connected components let a sewn-on button, contrasting lapel, sleeve cuff or neck retain
    # its colour instead of inheriting the garment motif. The source has no shared UVs.
    ids=np.arange(len(values))
    while True:
        prev=ids.copy()
        np.minimum.at(ids,indices,ids[indices].min(1)[:,None])
        ids=ids[ids]
        if np.array_equal(ids,prev):break
    return np.bincount(ids)[ids]


def decode(doc,blob,i):
    def extract(info,kind,width,count):
        slot=doc['bufferViews'][info['bufferView']]
        if 'byteStride' in slot:raise ValueError('The source should not be interleaved')
        pos=slot.get('byteOffset',0)+info.get('byteOffset',0)
        dtype={5126:'<f4',5123:'<u2',5121:'u1'}[kind]
        return np.frombuffer(blob,dtype=dtype,offset=pos,count=width*count).copy().reshape(count,width)
    a=doc['accessors'][i]
    width={'SCALAR':1,'VEC3':3,'VEC4':4}[a['type']]
    if 'sparse' not in a:return extract(a,a['componentType'],width,a['count'])
    sp=a['sparse']
    if 'bufferView' in a or a['componentType']!=5126:raise ValueError('Unexpected morph stream')
    x=np.zeros((a['count'],width),'<f4')
    ids=extract(sp['indices'],sp['indices']['componentType'],1,sp['count'])
    x[ids[:,0]]=extract(sp['values'],5126,width,sp['count'])
    return x


def remap(doc,blob,index,values):
    info=doc['accessors'][index]
    new=deepcopy(info)
    new['count']=len(values)
    if info.get('sparse'):
        mask=np.any(values!=0.,axis=1)
        indices=np.flatnonzero(mask).astype('<u2')
        sparse=new['sparse']
        sparse['count']=len(indices)
        sparse['indices']['bufferView']=view(doc,blob,indices.tobytes())
        sparse['values']['bufferView']=view(doc,blob,values[mask].tobytes())
    else:
        slot=view(doc,blob,values.tobytes())
        doc['bufferViews'][slot]['target']=34962
        new['bufferView']=slot
    return append(doc['accessors'],new)


def unroll(doc,blob,p,name,kind,wrap):
    attrs=p['attributes']
    original=decode(doc,blob,attrs['POSITION'])
    x,y,z=original.T
    indices=decode(doc,blob,p['indices']).astype(int).reshape(-1,3)
    size=components(original,indices)
    cloth=size==size.max()
    if name=='Body':
        # The dress collar must stay inside the zip jacket.
        collar=(size==158)&(z>0)
        original[collar,2]-=.019*(np.minimum(1,z[collar]/.04))
        original[collar,0]*=.82
        info=doc['accessors'][attrs['POSITION']]
        info.update(min=original.min(0).tolist(),max=original.max(0).tolist())
    # Keep the axis centred on the tapered leg even when a crease drifts off the joint.
    radius=np.maximum(np.max(abs(original[cloth]),axis=0),.001)
    u=.5+np.arctan2(x/radius[0],z/radius[2])/TAU
    if name.startswith('Sleeve'):
        curves=original[:-2].reshape(-1,28,3)
        xc,_,zc=curves.mean(1).T
        u[:-2]=.5+np.arctan2(x[:-2]-xc.repeat(28),z[:-2]-zc.repeat(28))/TAU
    if name.startswith('Skirt'):u=.5+np.arctan2(x,z)/TAU
    # Make separate vertices at the rear seam, sharing identical rest normals and morph deltas.
    seam=np.ptp(u[indices],axis=1)>.5
    cut=seam[:,None]&(u[indices]<.5)&cloth[indices]
    key=indices+len(original)*cut
    lookup,tri=np.unique(key,return_inverse=True)
    src=lookup%len(original)
    tri=tri.reshape(-1,3)
    if not np.array_equal(src[tri],indices):raise ValueError('Unrolling changed a face')
    curve=u[src]+(lookup>=len(original))
    width={'blossom':.078,'diamond':.073,'fluke':.102,'shell':.064,'twill':.05}[kind]
    coords=np.column_stack((curve*(wrap/2.)+.25,(y[cloth].max()-y[src])/(2.*width)+.07))
    # The centre of a plain, flat patch in each seamless tile is reserved for the other
    # components, including the neck. No new visible part, draw call or material split.
    coords[~cloth[src]]=[.5,.5]
    normals=decode(doc,blob,attrs['NORMAL'])[src]
    t=np.cross(np.array([0.,1.,0.]),normals)
    pole=np.linalg.norm(t,axis=1)<.0001
    t[pole]=np.cross(np.array([0.,0.,1.]),normals[pole])
    t/=np.linalg.norm(t,axis=1,keepdims=True)
    for field in [attrs,*p.get('targets',[])]:
        for label,index in field.items():
            values=(original if label=='POSITION' and field is attrs else decode(doc,blob,index))[src]
            if label=='COLOR_0':
                if values.dtype!=np.uint16:raise ValueError('Unexpected vertex colour encoding')
                # The tile modulates existing vertex dye. Preserve the average fabric colour.
                factor={'fluke':1.295,'diamond':1.192,'shell':1.165,'twill':1.085,'blossom':1.05}[kind]
                ids=cloth[src]
                values[ids,:3]=np.rint(values[ids,:3]*factor).clip(0,65535).astype(np.uint16)
            field[label]=remap(doc,blob,index,values)
    attrs['TEXCOORD_0']=array(doc,blob,coords,'VEC2')
    attrs['TANGENT']=array(doc,blob,np.column_stack([t,-np.ones(len(t))]),'VEC4')
    p['indices']=array(doc,blob,tri.ravel(),'SCALAR')


@lru_cache(maxsize=6)
def tile(kind):
    # Two repeats per side with a half-drop for the flukes.
    v,u=np.mgrid[:384,:384]/384.
    warp=TAU*u*96
    weft=TAU*v*96
    fibre=.5*np.cos(warp+.54*np.sin(weft))+.34*np.cos(weft+.44*np.sin(warp))+.16*np.cos(warp-weft)
    if kind=='twill':
        motif=.5+.5*np.cos(warp*.25-weft*.5)
    else:
        motif=repeat(kind,2*u,2*v)
        if kind=='fluke':
            motif*=.3+.7*((u<.5)==(v<.5))
    thread={'fluke':34,'blossom':19,'diamond':23,'shell':20,'twill':6}[kind]
    base={'fluke':226,'blossom':250,'diamond':235,'shell':238,'twill':244}[kind]
    relief=.125*fibre+.40*motif
    jacquard=np.array([-1.,-.74,-.27]) if kind=='blossom' else np.array([.72,.95,1.])
    rgb=(base+5.4*fibre)[:,:,None]+(thread*motif)[:,:,None]*jacquard
    plain=np.clip((np.hypot(u-.5,v-.5)-.006)*180.,0.,1.)
    rgb=255.+(rgb-255.)*plain[:,:,None]
    relief*=plain
    dx=np.roll(relief,1,axis=1)-np.roll(relief,-1,axis=1)
    dy=np.roll(relief,1,axis=0)-np.roll(relief,-1,axis=0)
    n=np.stack([dx,dy,np.ones_like(dx)*1.52],axis=-1)
    n/=np.linalg.norm(n,axis=2,keepdims=True)
    def encode(val):
        data=BytesIO()
        Image.fromarray(val.round().clip(0,255).astype('uint8')).save(data,'JPEG',quality=93,subsampling=0,optimize=True)
        return data.getvalue()
    return encode(rgb),encode(127.5+127.5*n)


def dress(doc,blob,person):
    apply_fit(doc,blob,person)
    child=person=='whale'
    styles={'Undershirt':('blossom',10),'Body':('blossom',12),'Blazer':('diamond',14),
            'Skirt':('fluke',14 if child else 18),'SkirtDark':('shell',18),
            'Vest':('diamond',10),'Windbreaker':('shell',14)}
    for side in ('L','R'):styles['Sleeve'+side]=('blossom',4)
    wardrobe={}
    def tailor(kind):
        if kind in wardrobe:return wardrobe[kind]
        tex=[]
        for label,payload in zip(['dye','thread'],tile(kind)):
            index=append(doc.setdefault('images',[]),{'name':kind+' | '+label,'mimeType':'image/jpeg',
                         'bufferView':view(doc,blob,payload)})
            tex.append(append(doc.setdefault('textures',[]),{'source':index}))
        mat={'name':'Whale | Woven '+kind,'doubleSided':True,
             'extensions':{'KHR_materials_specular':{'specularFactor':.225}},
             'pbrMetallicRoughness':{'metallicFactor':0.,'roughnessFactor':.77 if kind=='blossom' else .69,
                                      'baseColorTexture':{'index':tex[0]}},
             'normalTexture':{'index':tex[1],'scale':.72}}
        wardrobe[kind]=append(doc['materials'],mat)
        return wardrobe[kind]
    track_fit(doc,blob,*mobile_rig(doc,blob,person),tailor('twill'))
    styled=set()
    for node in doc['nodes']:
        name=node['name']
        if 'mesh' not in node or name not in styles:continue
        # Both shorts legs reference the same source mesh.
        if node['mesh'] in styled:continue
        styled.add(node['mesh'])
        kind,wrap=styles[name]
        p=doc['meshes'][node['mesh']]['primitives'][0]
        if 'COLOR_0' not in p['attributes'] or 'TEXCOORD_0' in p['attributes']:raise ValueError(name)
        unroll(doc,blob,p,name,kind,wrap)
        p['material']=tailor(kind)
    compact_meshes(doc)
    doc['asset']['extras']['textile']='Blue guide | waves, flukes and plum blossom'


if __name__=='__main__':
    for key in STOCK:
        doc,blob=read_stock(key)
        dress(doc,blob,key)
        write(doc,blob,ROOT/'caches/textiles'/(key+'-kit.glb'))
