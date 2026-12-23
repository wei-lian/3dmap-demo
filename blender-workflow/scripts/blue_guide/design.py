"""One pattern for orthographic design sheets and all three downstream stages."""
from .pattern import make_set
from .portrait import head,frames,eyes
from .coiffure import cap,hair
from .costume import clothes
from math import isfinite
from collections import Counter
from whale_mesh import sub, cross


def model(mood='neutral',face_only=False):
    pieces,piece=make_set()
    if not face_only:
        head(piece)
        frames(piece)
        hair(piece)
        cap(piece)
        clothes(piece)
    eyes(piece,mood)
    return pieces


def inspect(pieces):
    counts={}
    for key,obj in pieces.items():
        if not all(isfinite(v) for p in obj.points for v in p):
            raise ValueError('invalid coordinates: '+key)
        links=Counter()
        for f in obj.faces:
            for i,a in enumerate(f):
                links[a,f[i-1]]+=1
        if not all(n==1 and links[b,a]==n for (a,b),n in links.items()):
            raise ValueError('non manifold or winding: '+key)
        counts[key]=len(obj.points)
        for i,(start,n,m,caps) in enumerate(obj.charts):
            end=start+n*m+2*caps
            if end!=(obj.charts[i+1][0] if i+1<len(obj.charts) else len(obj.points)):
                raise ValueError('invalid chart: '+key)
    return counts


if __name__=='__main__':
    import numpy as np
    import json,struct
    from pathlib import Path
    folder=Path(__file__).resolve().parents[2]/'caches/blue-guide'
    folder.mkdir(exist_ok=True,parents=True)
    meta={}
    with (folder/'design.dat').open('wb') as f:
        for mood in ('neutral','shut','happy','open'):
            pieces=model(mood,mood!='neutral')
            counts=inspect(pieces)
            print(mood,len(pieces),sum(counts.values()))
            for name,obj in pieces.items():
                start=f.tell()
                pos=np.asarray(obj.points,np.float32)
                col=np.asarray(obj.colors,np.float32)
                ids=np.array([(face[0],face[j],face[j+1]) for face in obj.faces for j in range(1,len(face)-1)],np.uint32)
                p,q,r=pos[ids].transpose(1,0,2)
                v=np.einsum('ij,ij->i',p,np.cross(q-p,r)).sum()/6.
                if v<=0: print('wrong volume',name,v)
                f.write(pos.tobytes()+col.tobytes()+ids.tobytes())
                code=mood if obj.group=='02 Expression' else 'common'
                meta[code+'_'+name]=[code,obj.finish,start,len(pos),ids.size]
    (folder/'design.json').write_text(json.dumps(meta),encoding='utf-8')
