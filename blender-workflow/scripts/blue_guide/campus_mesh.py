"""Compile the approved model sheets into the child edition of the existing campus GLB.
The rig study stays static. All motion samplers here come from the campus character v006.
"""
from copy import deepcopy
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import json
import struct
import numpy as np
from PIL import Image
from .atlas import Island,pack

ROOT=Path(__file__).resolve().parents[2]
ART=ROOT/'assets/blue-guide'
BASE=ART/'campus-child_v006.glb'
SOURCE='31014a031762c83a730d5076189ff085a2c4bee794c2a4ab1fa5b2ecbd13a2f9'


def template():
    raw=BASE.read_bytes()
    if sha256(raw).hexdigest()!=SOURCE:raise ValueError('Wrong mobile motion template')
    n=struct.unpack_from('<I',raw,12)[0]
    return json.loads(raw[20:20+n]),bytearray(raw[28+n:])


def append(items,value):
    items.append(value)
    return len(items)-1


def view(doc,blob,payload):
    index=append(doc['bufferViews'],{'buffer':0,'byteOffset':len(blob),'byteLength':len(payload)})
    blob.extend(payload)
    blob.extend(bytes(-len(blob)%4))
    return index


def array(doc,blob,values,kind,bounds=False):
    indices=kind=='SCALAR'
    buf=np.asarray(values,dtype='<u2' if indices else '<f4')
    info={'componentType':5123 if indices else 5126,'count':len(buf),'type':kind,
          'bufferView':view(doc,blob,buf.tobytes())}
    if kind!='MAT4':doc['bufferViews'][info['bufferView']]['target']=34963 if indices else 34962
    if bounds:
        info['min']=buf.min(0).tolist()
        info['max']=buf.max(0).tolist()
    return append(doc['accessors'],info)


def images(doc,blob):
    # Derive a tangent-space normal texture from the same relief used in the studio.
    with Image.open(ART/'BlueGuide-surface_v004.png') as data:
        signal=np.asarray(data,dtype=np.float32)[:,:,0]/255
        dy,dx=np.gradient(signal)
        slope=np.stack((-dx*.54,dy*.54,np.ones_like(dx)),axis=2)
        slope/=np.linalg.norm(slope,axis=2,keepdims=True)
        normal=Image.fromarray(np.rint(127.5+127.5*slope).astype(np.uint8))
    with Image.open(ART/'BlueGuide-albedo_v004.png') as base:
        for image,id,q in [(base,'Watercolour',96),(normal,'Woven surface',94)]:
            f=BytesIO()
            image.save(f,format='JPEG',quality=q,subsampling=0,optimize=True)
            i=append(doc.setdefault('images',[]),{'name':id,'mimeType':'image/jpeg',
                                                    'bufferView':view(doc,blob,f.getvalue())})
            append(doc.setdefault('textures',[]),{'source':i})
    for name,rough,spec in [('Skin',.67,.2),('Eyes',.34,.25),('Silk',.56,.25),('Marine',.69,.25),
                            ('Stitches',.69,.21),('Frame',.39,.28)]:
        material={'name':'Whale | '+name,'extensions':{'KHR_materials_specular':{'specularFactor':spec}},
                  'pbrMetallicRoughness':{'metallicFactor':.14 if name=='Frame' else 0.,
                       'roughnessFactor':rough,'baseColorTexture':{'index':0}}}
        if name in ('Silk','Marine','Stitches'):material['normalTexture']={'index':1,'scale':.91}
        append(doc['materials'],material)


def mapping(parts):
    islands=[]
    uv={}
    for key,piece in parts.items():
        slots=uv[key]=[None]*len(piece.points)
        for chart in piece.charts:
            start,n,m,caps=chart
            item=Island(piece,chart)
            islands.append(item)
            slots[start:start+n*m]=[item]*(n*m)
            if caps:
                for side in (0,1):
                    cap=Island(piece,chart,side)
                    islands.append(cap)
                    slots[start+n*m+side]=cap
    agreed=pack(islands)
    if len(islands)!=333 or abs(agreed/.012-750.318)>.1:raise ValueError('Rebuild the approved UV layout first')
    return uv


def normals(p,ids):
    a,b,c=ids.T
    n=np.cross(p[b]-p[a],p[c]-p[a])
    points=np.zeros_like(p)
    for ind in (a,b,c):np.add.at(points,ind,n)
    length=np.linalg.norm(points,axis=1,keepdims=True)
    if not length.min()>0:raise ValueError('Invalid surface normals')
    return points/length


def tangents(position,n,uv,tri):
    # Accumulate in the UV charts so both copies of a UV seam have a valid tangent.
    a,b,c=tri.T
    e=position[b]-position[a]
    f=position[c]-position[a]
    u=uv[b]-uv[a]
    v=uv[c]-uv[a]
    sign=u[:,0]*v[:,1]-u[:,1]*v[:,0]
    if np.min(np.abs(sign))<1e-16:raise ValueError('Collapsed UV triangle')
    tangent=(e*v[:,1:2]-f*u[:,1:2])/sign[:,None]
    bitangent=(f*u[:,0:1]-e*v[:,0:1])/sign[:,None]
    t=np.zeros_like(position)
    b0=np.zeros_like(position)
    for col in tri.T:
        np.add.at(t,col,tangent)
        np.add.at(b0,col,bitangent)
    t-=(t*n).sum(1,keepdims=True)*n
    t/=np.linalg.norm(t,axis=1,keepdims=True)
    if not np.all(np.isfinite(t)):raise ValueError('Undefined tangent')
    handedness=np.where((b0*np.cross(n,t)).sum(1)>0,1.,-1.)
    return np.column_stack((t,handedness))


def mesh(doc,blob,parts,uv,keys,project,material,pleat=False,skin=None):
    # Compute normals before separating seam vertices to keep a continuous silhouette.
    pos=[]
    tex=[]
    faces=[]
    duplicate=[]
    for name in keys:
        piece=parts[name]
        base=len(pos)
        pos.extend(project(*p) for p in piece.points)
        cache={}
        for f in piece.faces:
            tile=uv[name][max(f)]
            corners=[]
            for j,(u,v) in zip(f,tile.uv(f)):
                key=(j,u,v)
                if key not in cache:
                    cache[key]=len(duplicate)
                    duplicate.append(j+base)
                    tex.append((u,1.-v))
                corners.append(cache[key])
            faces.extend((corners[0],corners[j],corners[j+1]) for j in range(1,len(corners)-1))
    if len(duplicate)>65535:raise ValueError('Use smaller export groups')
    ids=np.asarray(faces)
    p=np.asarray(pos,np.float64)
    src=np.asarray(duplicate)
    n=normals(p,src[ids])
    attrs={'POSITION':array(doc,blob,p[src],'VEC3',True),'NORMAL':array(doc,blob,n[src],'VEC3'),
           'TEXCOORD_0':array(doc,blob,tex,'VEC2')}
    primitive={'attributes':attrs,'indices':array(doc,blob,ids.ravel(),'SCALAR'),
               'material':next(i for i,m in enumerate(doc['materials']) if m['name']=='Whale | '+material)}
    if 'normalTexture' in doc['materials'][primitive['material']]:
        attrs['TANGENT']=array(doc,blob,tangents(p[src],n[src],np.asarray(tex),ids),'VEC4')
    if skin is not None:
        influences=[skin(*point) for point in p]
        joints=np.asarray([entry[0] for entry in influences],np.uint8)[src]
        values=np.asarray([entry[1] for entry in influences],np.float32)[src]
        joints[values<1.e-7]=0
        number=append(doc['accessors'],{'componentType':5121,'count':len(joints),'type':'VEC4',
                                        'bufferView':view(doc,blob,joints.tobytes())})
        doc['bufferViews'][doc['accessors'][number]['bufferView']]['target']=34962
        attrs['JOINTS_0']=number
        attrs['WEIGHTS_0']=array(doc,blob,values,'VEC4')
    if pleat:
        target=p.copy()
        x,y,z=target.T
        t=((.08-y)/.165).clip(0,1)
        z+=np.where(z>0,.097*t*np.minimum(1,z/.11),.15*z*t)
        y+=.018*t*t
        new=normals(target,src[ids])
        primitive['targets']=[{'POSITION':array(doc,blob,(target-p)[src],'VEC3',True),
                               'NORMAL':array(doc,blob,(new-n)[src],'VEC3')}]
    return primitive


def remove_orphans(doc,blob):
    """Keep the original node, mesh, sampler and image indices. Drop replaced geometry streams."""
    def table(name,visit):
        original=doc[name]
        kept=doc[name]=[]
        ids={}
        def remap(i):
            if i not in ids:
                val=original[i]
                ids[i]=append(kept,val)
                visit(val)
            return ids[i]
        return remap
    output=bytearray()
    def copy(v):
        offset=v.get('byteOffset',0)
        v['byteOffset']=len(output)
        output.extend(blob[offset:offset+v['byteLength']])
        output.extend(bytes(-len(output)%4))
    buf=table('bufferViews',copy)
    def collect(accessor):
        if 'bufferView' in accessor:accessor['bufferView']=buf(accessor['bufferView'])
        if 'sparse' in accessor:
            for k in ('indices','values'):
                info=accessor['sparse'][k]
                info['bufferView']=buf(info['bufferView'])
    entry=table('accessors',collect)
    material=table('materials',lambda m:None)
    for item in doc['meshes']:
        for p in item['primitives']:
            for row in [p['attributes'],*p.get('targets',[])]:
                for k,i in row.items():row[k]=entry(i)
            p['indices']=entry(p['indices'])
            p['material']=material(p['material'])
    for anim in doc['animations']:
        for sampler in anim['samplers']:
            for key in ('input','output'):sampler[key]=entry(sampler[key])
    for item in doc.get('skins',[]):item['inverseBindMatrices']=entry(item['inverseBindMatrices'])
    for im in doc['images']:im['bufferView']=buf(im['bufferView'])
    # Only mesh attributes have been replaced. Every joint index remains stable.
    used={o['mesh'] for o in doc['nodes'] if 'mesh' in o}
    if len(used)!=len(doc['meshes']):raise ValueError('Orphan mesh in mobile asset')
    doc['buffers'][0]['byteLength']=len(output)
    return output


def write(doc,blob,target):
    compressed=remove_orphans(doc,blob)
    data=json.dumps(doc,separators=(',',':')).encode()
    data+=b' '*(-len(data)%4)
    header=struct.pack('<4sIII4s',b'glTF',2,len(data)+len(compressed)+28,len(data),b'JSON')
    out=header+data+struct.pack('<I4s',len(compressed),b'BIN\0')+compressed
    target.parent.mkdir(parents=True,exist_ok=True)
    target.write_bytes(out)
    print(target,len(out),sha256(out).hexdigest())
