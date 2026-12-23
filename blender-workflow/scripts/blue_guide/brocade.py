"""Artwork for the jacquard. All repeat lengths are measured in the cut fabric's UV coordinates.
The tile generation uses only NumPy so that Blender and the mobile conversion share the same drawing.
"""
from functools import lru_cache
import numpy as np

TAU=2*np.pi


@lru_cache(maxsize=8)
def sampler(kind):
    size=192
    tile=np.zeros((size,size),np.float32)
    def stroke(x,y,weight=.014,glint=1.):
        u,v=x*size,y*size
        radius=int(np.ceil(2.8*weight*size))
        dy,dx=np.mgrid[-radius:radius+1,-radius:radius+1].reshape(2,-1,1)
        ix=np.floor(u+.5).astype(int)+dx
        iy=np.floor(v+.5).astype(int)+dy
        mask=glint*np.exp(-.5*((ix-u)**2+(iy-v)**2)/(weight*size)**2)
        np.maximum.at(tile,(iy%size,ix%size),mask)
    t=np.linspace(0,1,288)
    a=t*TAU
    def cubic(p0,p1,p2,p3,w=.013,s=1.):
        pts=np.stack(((1-t)**3,3*t*(1-t)**2,3*t*t*(1-t),t**3),1)@np.array([p0,p1,p2,p3])
        stroke(*pts.T,w,s)
    def pearl(x,y,r,v=.8):
        stroke(x+r*np.cos(a),y+r*np.sin(a),.012,v)
    if kind=='fluke':
        # A diving whale, a ripple and two bubbles, mirrored at the notch.
        cubic((.5,.44),(.45,.30),(.31,.29),(.17,.23),.014)
        cubic((.17,.23),(.265,.55),(.41,.455),(.437,.611),.014)
        cubic((.28,.34),(.326,.368),(.38,.393),(.412,.443),.009,.63)
        cubic((.284,.637),(.334,.60),(.402,.602),(.5,.638),.013,.86)
        tile[:]=np.maximum(tile,np.roll(tile[:,::-1],1,axis=1))
        pearl(.643,.167,.041)
        pearl(.525,.068,.017,.72)
        pearl(.01,.615,.04,.72)
        cubic((.385,.729),(.46,.688),(.53,.785),(.616,.73),.011,.83)
    elif kind=='blossom':
        for q in range(5):
            phi=(q/5-.25)*TAU
            x=.139+.095*np.cos(a)
            y=.082*np.sin(a)
            stroke(.5+x*np.cos(phi)-y*np.sin(phi),.5+x*np.sin(phi)+y*np.cos(phi),.014)
        pearl(.5,.5,.027)
        # Swirling water between the plum blossoms.
        phase=TAU*(t*1.62-.27)
        radius=.02+.136*t
        stroke(.012+radius*np.cos(phase),.002+radius*np.sin(phase),.014,.86)
        pearl(.167,.535,.028,.74)
        pearl(.832,.456,.018,.69)
    elif kind=='shell':
        for shift in (0.,.5):
            for r in (.47,.37,.27,.17):
                stroke(.5+shift+r*np.cos(a*.5),.78+shift-r*np.sin(a*.5)*.8,.013)
    elif kind=='diamond':
        stroke(t,.5+np.abs(t-.5),.014,.8)
        stroke(t,.5-np.abs(t-.5),.014,.8)
        for s in (-1,1):
            stroke(t,.5+s*np.abs(t-.5)+.066,.008,.52)
        stroke(.5+.122*np.cos(a)**3,.5+.157*np.sin(a)**3,.013)
    else:raise ValueError(kind)
    return tile


def repeat(kind,u,v):
    tile=sampler(kind)
    n=len(tile)
    x=(u%1.)*n
    y=(v%1.)*n
    i,j=x.astype(int)%n,y.astype(int)%n
    di,dj=x%1.,y%1.
    a,b=(i+1)%n,(j+1)%n
    return (1-dj)*((1-di)*tile[j,i]+di*tile[j,a])+dj*((1-di)*tile[b,i]+di*tile[b,a])


def jacquard(piece,u,v,color,data):
    """Keep the original painted light, shade, piping and hem; tint and raise only the thread."""
    name=piece.name
    if name=='Box pleats':
        # The first half faces inward. Line up the flukes with the sixteen box pleats.
        lower=piece.v[25]
        edge=np.clip((v-lower)*110,0.,1.)*np.clip((.95-v)*32,0.,1.)
        rise=(.914-v)/.257
        wave=repeat('shell',u*32,(.737-v)*9.4)*np.clip((.716-v)*80,0.,1.)
        whale=repeat('fluke',u*16+.5,rise)*np.clip((v-.69)*59,0.,1.)
        mask=(wave*.63+whale*np.clip((.925-v)*85,0.,1.))*edge
        tint=(.146,.143,.12)
    elif name=='Blouse' or name.startswith('Sleeve.'):
        wide=name=='Blouse'
        x=u*(10 if wide else 5)
        y=((1-v)*3.43 if wide else v*5.52)
        mask=repeat('blossom',x+.5,y+.29)*np.minimum(1.,np.minimum(v,1-v)*10.)
        tint=(-.091,-.067,-.021)
    elif name=='Waistband':
        mask=repeat('diamond',u*26,v-.05)*np.minimum(1.,np.minimum(v,1-v)*9.)
        tint=(.092,.081,.076)
    elif name.startswith('Suspender.'):
        mask=repeat('diamond',u*2,v*12)
        tint=(.093,.077,.06)
    elif name.startswith('Cuff.'):
        mask=repeat('shell',u*8,v*1.14)*np.minimum(1.,np.minimum(v,1-v)*8.)
        tint=(-.106,-.068,-.021)
    else:return color,data
    color+=mask[...,None]*tint
    data[:,:,0]+=.206*mask
    data[:,:,1]-=.195*mask
    return color,data
