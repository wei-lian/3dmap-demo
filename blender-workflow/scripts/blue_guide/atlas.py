"""Deterministic arc length UV islands. Each ring strip and both end caps get separate gutters."""
from math import ceil,pi
import struct,zlib
import numpy as np
from .brocade import jacquard

SIDE=2304
PAD=4


def arc(rows):
    return np.cumsum(np.r_[0,np.linalg.norm(np.diff(rows,axis=0),axis=2).mean(axis=1)])


class Island:
    def __init__(self,part,chart,side=None):
        self.name=part.name
        self.finish=part.finish
        start,n,m,caps=chart
        self.n=n
        xyz=np.asarray(part.points[start:start+m*n]).reshape(m,n,3)
        tone=np.asarray(part.colors[start:start+m*n]).reshape(m,n,3)
        self.side=side
        self.origin=start
        self.faces={}
        if side is not None:
            self.origin=start+side*n*(m-1)
            row=xyz[-1 if side else 0]
            center=start+n*m+side
            self.size=np.full(2,np.linalg.norm(row-row.mean(axis=0),axis=1).max()*2.)
            self.rgb=np.asarray(part.colors[center])
            self.loop=tone[-1 if side else 0]
            # UV points on the perimeter are sampled in the same order as the fan's ring.
            self.fan=center
            return
        # Rotate the cut to the back, not through the face, and duplicate its UV only there.
        self.cut=n//2
        columns=[(i+self.cut)%n for i in range(n+1)]
        rows=list(range(m))+([] if caps else [0])
        self.m=m
        self.closed=not caps
        xyz=xyz[rows][:,columns]
        self.rgb=tone[rows][:,columns]
        u=arc(xyz.transpose(1,0,2))
        v=arc(xyz)
        self.size=np.asarray((u[-1],v[-1]))
        self.u=u/self.size[0]
        self.v=v/self.size[1]
        # Keep the face and hair at their original density. Reserve extra space
        # for fine embroidery in the camera's close view of the outfit.
        self.density={'Blouse':2.8,'Sleeve':2.05,'Cuff':1.7,'Suspender':1.55,'Waistband':1.65,
                      'Box pleats':(1.45,1.27)}.get(self.name.split('.')[0],1.)
        self.size*=self.density

    def uv(self,face):
        if self.side is not None:
            a=np.asarray([j-self.origin for j in face])*2*pi/self.n
            uv=np.column_stack((np.cos(a),np.sin(a)))*.5+.5
            uv[face.index(self.fan)]=.5
        else:
            ids=np.asarray(face)-self.origin
            i,j=(ids%self.n-self.cut)%self.n,ids//self.n
            if i.max()-i.min()>1:i[i==0]=self.n
            if self.closed and j.max()-j.min()>1:j[j==0]=self.m
            uv=np.column_stack((self.u[i],self.v[j]))
        return ((self.corner+.5)+uv*(self.extent-1))/SIDE

    def pixels(self):
        w,h=self.extent
        x=(np.arange(-PAD,w+PAD)/(w-1)).clip(0.,1.)
        y=(np.arange(-PAD,h+PAD)/(h-1)).clip(0.,1.)
        def blend(a,b,u):
            return a+(b-a)*u[...,None]
        if self.side is not None:
            u,v=np.meshgrid(x-.5,y-.5)
            alpha=np.arctan2(v,u)*self.n/(2*pi)%self.n
            index=alpha.astype(int)%self.n
            edge=blend(self.loop[index],self.loop[(index+1)%self.n],alpha%1)
            return blend(self.rgb,edge,np.minimum(1.,2.*np.hypot(u,v)))
        def interpolate(c,t):
            i=(np.searchsorted(c,t,side='right')-1).clip(0,len(c)-2)
            return i,(t-c[i])/np.maximum(1e-9,c[i+1]-c[i])
        a,f=interpolate(self.u,x)
        b,g=interpolate(self.v,y)
        row=blend(self.rgb[:,a],self.rgb[:,a+1],f)
        return blend(row[b],row[b+1],g[:,None])


def texture_detail(island,colour):
    """Hair fibres follow each lock. The warp and weft are local to a cut piece of fabric.
    Channels on the data sheet are relief, roughness and a mask for the textile sheen.
    """
    w,h=island.extent
    u,v=np.meshgrid((np.arange(-PAD,w+PAD)/(w-1)).clip(0.,1.),
                    (np.arange(-PAD,h+PAD)/(h-1)).clip(0.,1.))
    role=island.finish
    plain={'Frame':.27,'Eyes':.265,'Ink':.52,'Lip':.43,'Silk':.49,'Skin':.63,'Leather':.42,
           'Marine':.65,'Twill':.72,'Embroidery':.63,'Cotton':.8,'Glint':.21}
    rough=plain.get(role,.74)
    data=np.zeros_like(colour)
    data[:,:,0]=.5
    data[:,:,1]=rough
    if island.side is not None:return colour,data
    # Whole repeats around the U seam. Fade into the neighbouring cap at each pole.
    edge=np.minimum(1.,np.minimum(v,1-v)*h*.3)
    if role=='Silk':
        phase=2*pi*u
        arc=phase+.053*np.sin(phase*2.+v*5.3)+.037*np.sin(v*10.2+phase+.17*island.origin)
        repeats=max(4,round(w/5))
        fibres=.52*np.cos(repeats*arc)+.3*np.sin((repeats-3)*arc+v*4.1)+.18*np.cos((repeats+5)*arc+v*3.9)
        lock=np.cos(5*arc-.4*np.sin(v*3.9))
        shine=np.exp(-((v-.63+.116*np.sin(phase*2.))/.13)**2)
        detail=(.076*fibres+.054*lock+.058*shine)*edge
        colour*=1.+detail[:,:,None]
        data[:,:,0]+=(.28*fibres+.16*lock)*edge
        data[:,:,1]-=(.06*fibres+.07*lock+.13*shine)*edge
    if role in ('Cotton','Marine','Twill','Embroidery','Leather'):
        x,y=2*pi*u*max(2,round(w/3.4)),2*pi*v*max(2,round(h/3.4))
        fibres=.41*np.sin(x+.47*np.cos(y))+.39*np.cos(y+.45*np.sin(x))+.2*np.cos((x+y)*.5)
        if role=='Twill':fibres=.64*fibres+.36*np.cos(x-y*.72)
        if role=='Embroidery':fibres=.33*fibres+.67*np.sin(x+y)
        strength=.044 if role=='Cotton' else .059
        colour*=1.+strength*(edge*fibres)[:,:,None]
        data[:,:,0]+=.27*edge*fibres
        data[:,:,1]+=.1*edge*fibres
        data[:,:,2]=.5 if role=='Leather' else 1.
        # Raised stitching follows the existing turned brim, cuff and skirt hem.
        row={'Crown':31,'Box pleats':23,'Waistband':2}.get(island.name)
        if island.name.startswith('Cuff.'):row=island.m-3
        if row:
            d=(v-island.v[row])*h
            stitches=1.-np.clip(2.5*(-.45-np.sin(2*pi*max(5,round(w/6.7))*u)),0.,1.)
            thread=stitches*np.exp(-d*d/2.54)
            seam=np.exp(-((abs(d)-1.86)/1.14)**2)
            data[:,:,0]+=.22*thread-.11*seam
            colour=colour*(1.-.06*seam[:,:,None])+.115*thread[:,:,None]
    return jacquard(island,u,v,colour,data)


def pack(islands):
    # Coherent texel density. Keep small eyelash, finger and rim features paintable.
    islands.sort(key=lambda k:-k.size[1])
    def layout(scale):
        x=y=height=0
        for item in islands:
            floor=8 if item.side is not None else 16
            item.extent=np.maximum(floor,np.ceil(item.size*scale)).astype(int)
            w,h=item.extent+2*PAD
            if w>SIDE:return False
            if x+w>SIDE:
                x,y,height=0,y+height,0
            item.corner=np.array((x+PAD,y+PAD))
            x+=w
            height=max(height,h)
            if y+height>SIDE:return False
        return True
    low,high=.1,45.
    for _ in range(16):
        mid=(low+high)*.5
        if layout(mid):low=mid
        else:high=mid
    if not layout(low):raise ValueError('Cannot pack UV charts')
    return float(low)


def write_png(path,buf):
    def chunk(tag,data):
        size=struct.pack('>I',len(data))
        crc=struct.pack('>I',zlib.crc32(tag+data))
        return size+tag+data+crc
    data=b''.join(b'\0'+row.tobytes() for row in buf[::-1])
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',SIDE,SIDE,8,2,0,0,0))+
                     chunk(b'IDAT',zlib.compress(data,6))+chunk(b'IEND',b''))


def atlas(parts,path):
    islands=[]
    entries={}
    for name,part in parts.items():
        refs=[None]*len(part.points)
        entries[name]=refs
        for chart in part.charts:
            start,n,m,caps=chart
            band=Island(part,chart)
            islands.append(band)
            refs[start:start+n*m]=[band]*(n*m)
            if caps:
                for side in (0,1):
                    cap=Island(part,chart,side)
                    islands.append(cap)
                    refs[start+n*m+side]=cap
    density=pack(islands)
    bitmap=np.full((SIDE,SIDE,3),231,np.uint8)
    detail=np.full_like(bitmap,[128,190,0])
    pixels=0
    for island in islands:
        x,y=island.corner
        w,h=island.extent
        pixels+=w*h
        color,cloth=texture_detail(island,island.pixels())
        for target,image in ((bitmap,color),(detail,cloth)):
            target[y-PAD:y+h+PAD,x-PAD:x+w+PAD]=np.rint(image.clip(0.,1.)*255.).astype(np.uint8)
    surface=path.with_name('BlueGuide-surface.png')
    write_png(path,bitmap)
    write_png(surface,detail)
    return entries,{'islands':len(islands),'texture':path.name,'surface':surface.name,'resolution':SIDE,'padding':PAD,
                    'usage':float(pixels/SIDE**2),'texels_per_metre':density/.012,
                    'detail_density':{i.name:i.density for i in islands if i.side is None and i.density!=1.}}
