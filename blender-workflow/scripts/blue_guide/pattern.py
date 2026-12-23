"""Model-space design in the scale of the source illustration, Y up, looking towards +Z."""
from math import cos,sin,tau,pi,exp,sqrt,hypot,dist
from whale_mesh import Part, rgb, mix, ramp, spline

UNIT=.012
HEIGHT=93.5
EYE=52.17
HIP=26.2
KNEE=14.4
ANKLE=4.78
NECK=39.36
SHOULDER=(6.44,37.18,0.)
ELBOW=(12.11,31.72,-.35)
WRIST=(17.56,26.58,.54)
KNUCKLE=(19.45,24.83,1.07)
SKIN='#ffe4dc'
MILK='#fff5f0'
WHITE='#fffeff'
BLUE='#075298'
INK='#143263'
LILAC='#c2ceef'


def fade(v):
    x=max(0,min(1,v))
    return x*x*(3-2*x)


def oriented(p,s):
    return p[0]*s,*p[1:]


class Pattern(Part):
    """Store each section's parametric rings for the final UV layout, independently of colours."""
    def __init__(self,name,group,finish,bind):
        super().__init__(name)
        self.group=group
        self.finish=finish
        self.bind=bind
        self.charts=[]

    def rings(self,loops,caps=True,flip=False):
        start=len(self.points)
        loops=list(map(list,loops))
        n=len(loops[0])
        self.charts.append((start,n,len(loops),caps))
        super().rings(loops,caps,flip)

    def patch(self,x,y,w,h,surface,depth,bulge,paint,tilt=0,sides=40,rings=8):
        """A curved closed relief, including a recessed back and a rolled edge."""
        sections=[]
        # Parameter order is reversed at the equator: one connected closed volume.
        for r,b in [(.07,-.067),(.61,-.059),(.95,-.039),(1.,.0)]+[
                ((rings-j)/rings,bulge*(1-((rings-j)/rings)**2)) for j in range(1,rings)]:
            loop=[]
            for i in range(sides):
                a=tau*i/sides
                u,v=r*cos(a),r*sin(a)
                ax=x+w*u*cos(tilt)-h*v*sin(tilt)
                ay=y+w*u*sin(tilt)+h*v*cos(tilt)
                pt=(ax,ay,surface(ax,ay)+depth+b)
                loop.append((pt,paint(u,v,r) if callable(paint) else paint))
            sections.append(loop)
        self.rings(sections)

    def circle(self,path,width,paint,sides=10):
        """Closed, near-planar round rim. No double seam or overlapping caps."""
        sections=[]
        for j,(x,y,z) in enumerate(path):
            prev,nxt=path[j-1],path[(j+1)%len(path)]
            dx,dy=nxt[0]-prev[0],nxt[1]-prev[1]
            m=width/hypot(dx,dy)
            c=paint(j/len(path)) if callable(paint) else paint
            sections.append([((x+m*dy*cos(tau*k/sides),y-m*dx*cos(tau*k/sides),z+width*sin(tau*k/sides)),c)
                             for k in range(sides)])
        first=len(self.points)
        self.rings(sections,False,True)
        end=len(self.points)-sides
        for i in range(sides):
            a=(i-1)%sides
            self.faces.append((first+a,first+i,end+i,end+a))


def make_set():
    pieces={}
    def piece(name,group,finish='Fabric',bind='head'):
        if name in pieces:raise ValueError(name)
        obj=Pattern(name,group,finish,bind)
        pieces[name]=obj
        return obj
    return pieces,piece
