"""Lakeside timber work, planted edge and hillside paths in approximate local metres."""
from math import cos, sin, atan2, degrees, hypot, tau
from random import Random

WOOD = '#855534'
TRIM = '#634433'
TILE = '#584339'
PEBBLE = ['#78817d','#929383','#a29b83','#5a695f','#707973']


def mounded(f,x,y,z,rx,h,rz,tint,seed,facets=7):
    """Solid uneven lobes shared by the rockwork and cascading willow branches."""
    loop=[]
    for i in range(facets):
        a=tau*i/facets+seed
        r=1+.11*sin(i*13+seed)
        loop.append((x+rx*r*cos(a),y+.15*h*sin(i+seed),z+rz*r*sin(a)))
    top=(x+rx*.22*cos(seed),y+h,z+rz*.24*sin(seed))
    base=(x-rx*.16*cos(seed),y-h,z-rz*.11*sin(seed))
    for i,p in enumerate(loop):
        f.face([loop[i-1],p,base],tint)
        f.face([p,loop[i-1],top],tint)


def walkway(f,points):
    for j,((ax,az),(bx,bz)) in enumerate(zip(points,points[1:])):
        w=hypot(bx-ax,bz-az)
        d=f.local((ax+bx)*.5,j*.009,(az+bz)*.5,degrees(atan2(bz-az,bx-ax)))
        d.box(0,.69,0,w+.6,.28,3.37,TRIM,'#b28255')
        for side in (-1,1):
            z=side*1.54
            for t in (.94,1.59,1.91):
                d.box(0,t,z,w+.42,.09,.13,WOOD)
            posts=round(w/1.91)
            for i in range(posts):
                x=w*(i/posts-.5)
                d.box(x,.98,z,.145,2,.15,TRIM)
                for k in (1,2):
                    d.box(x+w*k/(3*posts),1.27,z,.071,.87,.072,WOOD)
        for k in range(round(w/.51)):
            d.slab(k*.51-w/2,.839,0,.034,3.14,WOOD)
    for (x,z),angle in ((points[0],-66),(points[-1],10)):
        end=f.local(x,0,z,angle)
        for i in range(5):
            end.box(.32*i,.77-.105*i,0,.37,.17,3.22,WOOD)


def willow(f,rng):
    height=rng.uniform(7.8,10.7)
    f.post(0,-.12,0,.28,height*.59,'#69533e',7)
    for j in range(6):
        theta=j*tau/6+.32
        r=rng.uniform(1.19,2.86)
        x,z=cos(theta)*r,sin(theta)*r
        h=height*rng.uniform(.64,.81)
        f.beam((0,height*.32,0),(x,h,z),.17,'#6e6043')
        mounded(f,x,h,z,2.31,2.52,2.28,'#7ca444' if j%2 else '#91b94e',theta)
        for k in (-1,0,1):
            a=theta+k*.58
            u,v=x+cos(a)*1.64,z+sin(a)*1.64
            length=rng.uniform(2.1,4.06)
            mounded(f,u,h-length*.54,v,.61,length,.79,
                    ['#7c9f4b','#93b34a','#9dbf5b'][k+1],a,5)


def pavilion(f):
    """Four-post lakeside shelter with an open entrance, seat rail and hipped tile roof."""
    f.box(-1.4,.33,0,10.6,.48,7.36,TRIM,'#af855e')
    # The west edge is already ashore. Three timber steps reach the grass here.
    for i in range(3):
        top=.43-.14*i
        f.box(-6.91-.42*i,top/2,0,.425,top,2.67,TRIM,'#ac8052')
    for i in range(26):
        f.slab(-6.63+i*.405,.578,0,.023,7.31,WOOD)
    for x in (-5.87,-2.47,2.47):
        for side in (-1,1):
            f.post(x,-.52,3.06*side,.17,.95,TRIM,7)
    for i in range(4):
        end=f.local(0,0,0,i*90)
        end.box(-2.47,2.32,2.47,.32,3.85,.32,TRIM)
        end.box(0,3.87,2.47,5.5,.33,.29,TRIM)
        if i in (0,1):
            continue
        end.box(0,.97,2.51,4.76,.15,.52,WOOD)
        end.box(0,1.62,2.51,4.81,.12,.15,TRIM)
        for j in (-1,0,1):
            end.box(j*1.28,1.04,2.53,.09,1.15,.1,TRIM)
    for i in range(10):
        width=7.36-.7*i
        top=width-.69
        y=4.03+i*.20
        def ring(w,h):
            return [f.pt(x*w/2,h,z*w/2) for x,z in ((-1,-1),(1,-1),(1,1),(-1,1))]
        f.m.prism(ring(width,y),ring(top,y+.256),TILE if i%2 else '#6b5041')
    f.post(0,5.98,0,.16,.5,TRIM,6)


def boulder(f,rng,x,y,z,rx,h,rz,tint):
    """Blunt rocks with an embedded foot, wide shoulder and small tilted table."""
    n=7
    phase=rng.random()
    direction=[(cos(phase+tau*j/n),sin(phase+tau*j/n)) for j in range(n)]
    lean=rng.uniform(-.22,.22)
    def ring(level,size):
        row=[]
        for u,v in direction:
            scale=size*rng.uniform(.88,1.09)
            row.append((x+rx*(scale*u+lean*level),y+h*(level+(.09*v*scale if level else 0)),z+rz*scale*v))
        return row
    base,wide,top=ring(0,.84),ring(.66,1),ring(1,.61)
    f.face(base,tint)
    f.face(top[::-1],tint)
    for a,b in ((base,wide),(wide,top)):
        for i in range(n):
            f.face([a[i-1],b[i-1],b[i],a[i]],tint)


def cascade(f,rng):
    """A broad, stepped west bank with a dark, recessed two-tier watercourse."""
    # One solid curtain of rock. All six courses share the same width and crest.
    rows=[]
    for j in range(17):
        z=(j-8)*1.29
        center=abs(j-8)<=1
        h=9.57 if center else 9.5-.039*z*z+rng.uniform(-.48,.61)
        x=.08 if center else rng.uniform(.19,1.04)
        ledge=.94 if center else rng.uniform(1.24,2.2)
        rows.append([(-6.1,-.63,z),(2.96,-.63,z),(2.49,h*.17,z),
                     (ledge,h*.49,z),(x,h*.61,z),(x-.48,h,z),(-5.31,h-.47,z)])
        for i in range(2):
            mounded(f,rng.uniform(-4.8,-1.55),h-.21,z,2.16,rng.uniform(1.23,2.75),1.77,
                    ['#4f7842','#386949','#738e45'][j%3],z+i)
        if center:
            continue
        for i in range(2):
            boulder(f,rng,1.19+i*.38,-.48,z,1.45-i*.16,
                    rng.uniform(1,3.58)-i*.31,1.35,rng.choice(PEBBLE))
        boulder(f,rng,x-.37,h*.40,z,1.14,rng.uniform(1.67,3.39),1.21,rng.choice(PEBBLE))
        mounded(f,x-.77,h-.64,z,.72,rng.uniform(1,2.42),1.31,'#52723b',z)
    f.face(rows[0][::-1],PEBBLE[3])
    f.face(rows[-1],PEBBLE[3])
    for j,(a,b) in enumerate(zip(rows,rows[1:])):
        for i in range(len(a)):
            tint='#3e5357' if 6<=j<=9 and 2<=i<=5 else PEBBLE[(i+3*j)%5]
            f.face([a[i-1],a[i],b[i],b[i-1]],tint)
    f.box(-.19,9.62,0,1.11,.34,3.39,'#485b56')
    for k in range(9):
        z=(k-4)*.34
        shift=rng.uniform(-.17,.19)
        tone=['#7cb4c4','#a8d6da','#d8f1ec','#9bc3d0'][k%4]
        fall=[(.4,9.76,z*.77),(.72,9.28,z*.83),(.99,6.04,z+shift),
              (1.71,5.29+shift,z),(2.73,1.71,z+shift),(3.19,.57,z*1.43),(3.94,.15,z*1.69)]
        for i,(a,b) in enumerate(zip(fall,fall[1:])):
            f.beam(a,b,.32 if i<3 else .43,tone,.13)
        boulder(f,rng,3.74,-.05,z*1.51,.98,rng.uniform(.26,.48),.58,'#c5e4de')
    for radius in (2.37,3.74,4.65):
        f.ring(3.1,.109,0,radius,.096,'#92ced1',19,-1.16,1.16)


def garden(mesh,f,data):
    """Local landmarks follow the same labelled plan used for the paper illustration."""
    site=data['garden']
    rng=Random(1531)
    walkway(f,site['deck'])
    for x,z in site['trees']:
        willow(f.local(x,0,z),rng)
    pavilion(f.local(site['pavilion'][0],0,site['pavilion'][1]))
    cascade(f.local(site['cascade'][0],0,site['cascade'][1]),rng)
    for (x,z),(a,b) in zip(site['steps'],site['steps'][1:]):
        count=max(1,round(hypot(a-x,b-z)/1.3))
        for j in range(count):
            boulder(f,rng,x+(a-x)*j/count,-.39,z+(b-z)*j/count,.65,.61,.72,rng.choice(PEBBLE))
    for x,z,w,d,angle in site['beds']:
        bed=f.local(x,0,z,angle)
        bed.box(0,.074,0,w,.18,d,'#548777','#709458')
        for i in range(82):
            mounded(bed,rng.uniform(-w/2,w/2),.39,rng.uniform(-d/2,d/2),.34,.28,.33,
                    ['#f2a145','#ec738e','#fabb77','#d35970'][i%4],i,4)
    for ribbon in data['trails']:
        for a,b in zip(ribbon,ribbon[1:]):
            for i in (0,1):
                mesh.face([a[i],a[i+1],b[i+1],b[i]],'#d2bd97')
            for i in (0,-1):
                x,y,z=a[i]
                u,h,v=b[i]
                edge=[a[i],b[i],(u,h-.48,v),(x,y-.48,z)]
                mesh.face(edge if i==0 else edge[::-1],'#a39780')
