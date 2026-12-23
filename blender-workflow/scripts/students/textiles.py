"""Cloth prints baked into the garment cuts, with a repeating tangent-space micro weave."""
from functools import lru_cache
import numpy as np
from PIL import Image

TAU=2*np.pi


def tailoring_space(surface,edge=1024):
    """Rasterise garment positions into the source UV islands.
    Rotated UV charts keep a horizontal weft across the front and back of a posed shirt.
    """
    grid=np.zeros((edge,edge,3),np.float32)
    uv=surface.uv[surface.triangles[:,:,1]]*edge-.5
    xyz=surface.xyz[surface.triangles[:,:,0]]
    low=np.maximum(0,np.floor(uv.min(1)).astype(int)-2)
    high=np.minimum(edge,np.ceil(uv.max(1)).astype(int)+3)
    # Fill a two texel bleed around the edge for bilinear sampling.
    confidence=np.full((edge,edge),-1.,np.float32)
    for start in range(0,len(uv),260):
        ids=slice(start,start+260)
        sizes=high[ids]-low[ids]
        n=sizes[:,0]*sizes[:,1]
        tri=np.repeat(np.arange(start,start+len(n)),n)
        j=np.arange(n.sum())-np.repeat(np.cumsum(n)-n,n)
        width=np.repeat(np.maximum(1,sizes[:,0]),n)
        x,y=low[tri,0]+j%width,low[tri,1]+j//width
        a,b,c=uv[ids].transpose(1,0,2)
        u,v=b-a,c-a
        det=u[:,0]*v[:,1]-v[:,0]*u[:,1]
        det[abs(det)<1e-10]=np.nan
        i=tri-start
        dx,dy=x-a[i,0],y-a[i,1]
        f=(dx*v[i,1]-dy*v[i,0])/det[i]
        g=(dy*u[i,0]-dx*u[i,1])/det[i]
        bary=np.column_stack([1-f-g,f,g])
        val=bary.min(1).astype(np.float32)
        best=(val>confidence[y,x]) & np.isfinite(val)
        np.maximum.at(confidence,(y[best],x[best]),val[best])
        best&=val==confidence[y,x]
        grid[y[best],x[best]]=np.einsum('ij,ijk->ik',bary[best],xyz[tri[best]])
    return grid,confidence>-.95


def line(t,width):
    return np.exp(-np.square(((t+.5)%1.-.5)/width))


def finish(image,style,person,surface,mask):
    p,covered=tailoring_space(surface)
    x,y,z=np.moveaxis(p,-1,0)
    shade=np.asarray(image,dtype=np.float32)
    # Dye sits below the printed library monogram and does not cover denim or striped lining.
    mask=covered&mask
    y=y/person.height*1.77
    v=(1.455-y)
    u=x+.16*z*np.clip((np.abs(x)-.109)/.1,0,1)
    dark=person.key=='qing' or style!='tee'
    if style=='knit':
        # Tonal tattersall check with a much finer cross-thread, scaled in centimetres.
        q=(.065 if person.key in ('yan','qing','he') else .044)
        a,b=u/q,v/q
        def band(t):
            return (11.7*line(t,.047)+4.8*(line(t+.117,.021)+line(t-.117,.021))-
                    6.4*line(t+.5,.146)+2.8*line(2*t+.5,.076))
        signal=band(a)+band(b)+1.6*np.cos(TAU*(a-b)*5.)
        dye=np.array([.83,.982,1.1]) if person.gender=='male' else np.array([1.,.95,.88])
    elif style=='tee':
        # Low-contrast waves echo the lake. A plain area protects the chest mark.
        quiet=np.clip((np.hypot(x-.055*person.height/1.77,y-1.361)-.031)/.032,0.,1.)
        phase=v/.054+.16*np.sin(TAU*u/.214+v*1.7)+.067*np.sin(TAU*u/.118-v*2.6)
        roll=line(phase,.047)+.76*line(phase-.142,.038)+.43*line(phase-.26,.029)
        signal=(roll*13.-2.85)*quiet*(.62+.38*np.cos(v*13.4))
        signal+=1.69*np.cos(TAU*v/.009)
        dye=np.array([1.,.87,.72]) if dark else np.array([-1.25,-1.,-.72])
        mask&=~((np.abs(x-.054)<.03)&(np.abs(y-1.361)<.027)&(z>.04))
    else:
        # Herringbone cotton drill. Medium chevrons remain visible below full resolution.
        turn=np.abs((u/.049+.5)%1.-.5)*.049
        twill=(turn*.68+v)/.0135
        signal=4.55*np.cos(TAU*twill)+2.9*np.cos(TAU*u/.049)+2.9*line(u/.049,.073)
        signal+=2.*np.cos(TAU*(turn+v)/.0075)
        dye=np.array([.85,.96,1.])
    yy,xx=np.indices(mask.shape,dtype=np.float32)
    fleck=np.sin(1.79*xx+.66*np.sin(1.83*yy))+np.cos(1.83*yy+.41*np.sin(1.79*xx))
    signal+=fleck*(1.37 if style=='tee' else 1.82)
    shade[mask]+=signal[mask,None]*dye
    return Image.fromarray(np.rint(shade).clip(0,255).astype(np.uint8))


@lru_cache(maxsize=3)
def weave(name):
    """One small periodic repeat, independent of skin and hair. Texel spacing ~0.8 mm."""
    v,u=np.mgrid[:256,:256]/256.
    a,b=TAU*64*u,TAU*64*v
    cross=np.cos(a)*np.cos(b)
    if name=='tee':
        height=.12*np.cos(a+.98*np.cos(b*.5))+.06*np.cos(b)+.055*cross
    elif name=='coat':
        height=.136*np.cos(a-b)+.057*np.sin(a)+.054*np.cos(b)+.039*cross
    else:
        height=.094*np.sin(a+.73*np.sin(b))+.093*np.cos(b+.46*np.sin(a))+.057*cross
    dx=np.roll(height,1,axis=1)-np.roll(height,-1,axis=1)
    dy=np.roll(height,1,axis=0)-np.roll(height,-1,axis=0)
    n=np.stack([dx,-dy,np.ones_like(dx)*1.45],axis=-1)
    n/=np.linalg.norm(n,axis=-1,keepdims=True)
    return Image.fromarray(np.rint(127.5+127.5*n).astype(np.uint8))


def tangent_frame(xyz,normals,uv,triangles):
    a,b,c=triangles.T
    e,f=xyz[b]-xyz[a],xyz[c]-xyz[a]
    s,t=uv[b]-uv[a],uv[c]-uv[a]
    # Weld only identical position/UV pairs. Each seam may reverse handedness.
    sign=np.sign(s[:,0]*t[:,1]-s[:,1]*t[:,0])[:,None]
    values=np.column_stack((sign*(e*t[:,1:2]-f*s[:,1:2]),sign*(f*s[:,0:1]-e*t[:,0:1])))
    sums=np.zeros((len(xyz),6))
    for idx in (a,b,c):np.add.at(sums,idx,values)
    frame=sums[:,:3]
    frame-=(frame*normals).sum(1,keepdims=True)*normals
    mask=np.linalg.norm(frame,axis=1)<1.e-11
    fallback=np.eye(3)[np.argmin(abs(normals[mask]),axis=1)]
    frame[mask]=np.cross(normals[mask],fallback)
    frame/=np.linalg.norm(frame,axis=1,keepdims=True)
    flip=(np.cross(normals,frame)*sums[:,3:]).sum(1)
    return np.column_stack([frame,np.where(flip<0.,-1.,1.)])
