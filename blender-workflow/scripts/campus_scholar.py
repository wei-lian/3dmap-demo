"""Derive the campus edition directly from the supplied Lu You GLB without reskinning it.
Run from the project root with a path to the approved source file as the only argument.
"""
from hashlib import sha256
from pathlib import Path
from io import BytesIO
from PIL import Image, ImageFilter
import numpy as np
import json
import struct
import sys

EXPECTED='f5c477476b9005271e41e2f636f9a162e85c10d724e8c8f528468aef10ca18e1'
OUTPUT=Path(__file__).resolve().parents[1]/'caches/textiles/luyou-kit.glb'


def silk(image):
    """Lift the supplied five-petal jacquard without sharpening the face, lettering or straw.
    Process strips with overlapping filter margins to keep the working set bounded.
    """
    out=image.copy()
    for y in range(0,image.height,192):
        y0=max(0,y-12)
        end=min(y+192,image.height)
        region=image.crop((0,y0,image.width,min(end+12,image.height)))
        rgb=np.asarray(region,dtype=np.int16)
        r,g,b=np.moveaxis(rgb,-1,0)
        cloth=(b>r+11)&(b<r+37)&(r>82)&(b<251)&(g>=r-2)&(g<r+17)
        matte=Image.fromarray(cloth.astype('uint8')*255)
        weight=np.asarray(matte.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1)),np.float32)/255.
        luma=region.convert('L')
        # The two scales distinguish the high points of the pale motif from the fine weave.
        line=np.asarray(luma.filter(ImageFilter.GaussianBlur(.59)),np.float32)
        diff=line-np.asarray(luma.filter(ImageFilter.GaussianBlur(2.65)))
        thread=np.asarray(luma)-line
        raised=(diff*1.18+np.maximum(0,diff-2.)*.57+thread*.36).clip(-8.,23.)
        adjusted=rgb+(raised*weight)[:,:,None]
        block=adjusted[y-y0:end-y0]
        out.paste(Image.fromarray(np.rint(block).clip(0,255).astype('uint8')),(0,y))
    return out


def derive(path,output=OUTPUT):
    src=path.read_bytes()
    if sha256(src).hexdigest()!=EXPECTED:raise ValueError('Expected the supplied Lu You GLB')
    _,_,_,size,_=struct.unpack_from('<4sIIII',src)
    doc=json.loads(src[20:20+size])
    raw=memoryview(src)[28+size:]
    # Retain every original triangle, joint, tangent, vertex colour, face target and clip.
    # Preserve small details in the albedo. Normal and roughness keep the campus sampling budget.
    albedo=doc['images'][0]['bufferView']
    limits={doc['images'][i]['bufferView']:edge for i,edge in ((0,3072),(2,2048),(3,1024))}
    out=bytearray()
    for i,view in enumerate(doc['bufferViews']):
        offset=view.get('byteOffset',0)
        payload=raw[offset:offset+view['byteLength']]
        if i in limits:
            with Image.open(BytesIO(payload)) as image:
                if i==albedo:image=silk(image)
                else:image.draft('RGB',(limits[i],limits[i]))
                image.thumbnail((limits[i],limits[i]),Image.Resampling.LANCZOS)
                target=BytesIO()
                image.save(target,'JPEG',quality=95 if i==albedo else 93,subsampling=0,optimize=True)
                payload=target.getvalue()
        view.update(byteOffset=len(out),byteLength=len(payload))
        out.extend(payload)
        out.extend(bytes(-len(out)%4))
    doc['buffers'][0]['byteLength']=len(out)
    doc['asset']['extras']={'sourceSHA256':EXPECTED,'campusTextureLimit':3072,'textile':'Plum and cloud jacquard'}
    root=next(n for n in doc['nodes'] if n['name']=='Root')
    root['extras']={'stride':.36,'height':1.141004,'eye':.863,'campusScale':1.36}
    data=json.dumps(doc,ensure_ascii=False,separators=(',',':')).encode()
    data+=b' '*(-len(data)%4)
    header=struct.pack('<4sIII4s',b'glTF',2,28+len(data)+len(out),len(data),b'JSON')
    result=header+data+struct.pack('<I4s',len(out),b'BIN\0')+out
    output.parent.mkdir(exist_ok=True,parents=True)
    output.write_bytes(result)
    print(output,len(result),sha256(result).hexdigest())


if __name__=='__main__':derive(Path(sys.argv[1]))
