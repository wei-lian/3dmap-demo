"""Metric, Y-up frames for the south campus. Parent meshes own all vertices."""
from math import cos, sin, radians, hypot, tau

CHALK = '#ebe9df'
WHITE = '#f6f4eb'
STONE = '#d7d9d5'
SHADOW = '#929d9f'
SILL = '#c0c9c7'
ROOF = '#40484c'
DARK = '#35424b'
GLASS = 'window:#365365'
CYAN = 'window:#577886'
STRIP = 'accent:#52c8cd'


def join_seams(part):
    """Discard the two inward interface faces shared by adjacent solid spans."""
    lookup,shared={},set()
    for i,loop in enumerate(part.polys):
        key=tuple(sorted(loop))
        if key not in lookup:
            lookup[key]=i
            continue
        j=lookup[key]
        other=part.polys[j][::-1]
        k=other.index(loop[0])
        if loop!=other[k:]+other[:k] or j in shared:
            raise ValueError(f'Duplicate surface in {part.name} at {j} and {i}')
        shared.update((i,j))
    part.polys=[f for i,f in enumerate(part.polys) if i not in shared]
    part.paint=[p for i,p in enumerate(part.paint) if i not in shared]


class Frame:
    """Right is +x, up +y and out of a facade is +z. Clockwise map angles."""
    def __init__(self, mesh, x=0, y=0, z=0, angle=0, unit=1):
        self.m, self.x, self.y, self.z, self.unit = mesh, x, y, z, unit
        self.angle = angle
        self.c, self.s = cos(radians(angle))*unit, sin(radians(angle))*unit

    def pt(self, x, y, z):
        return self.x+self.c*x-self.s*z, self.y+y*self.unit, self.z+self.s*x+self.c*z

    def local(self, x=0, y=0, z=0, angle=0):
        return Frame(self.m, *self.pt(x,y,z), self.angle+angle, self.unit)

    def face(self, points, color):
        self.m.face([self.pt(*p) for p in points], color)

    def panel(self, x, y, z, w, h, color):
        a, b, l, r = y-h/2, y+h/2, x-w/2, x+w/2
        self.face([(l,a,z),(r,a,z),(r,b,z),(l,b,z)],color)

    def slab(self, x, y, z, w, d, color):
        a,b,l,r = z-d/2,z+d/2,x-w/2,x+w/2
        self.face([(l,y,a),(l,y,b),(r,y,b),(r,y,a)],color)

    def volume(self, loop, y, h, color, cap=None):
        self.m.prism([self.pt(x,y,z) for x,z in loop],[self.pt(x,y+h,z) for x,z in loop],color,cap)

    def box(self, x, y, z, w, h, d, color, cap=None):
        a,b,l,r = z-d/2,z+d/2,x-w/2,x+w/2
        self.volume([(l,a),(r,a),(r,b),(l,b)],y-h/2,h,color,cap)

    def post(self,x,y,z,r,h,color,sides=10):
        self.m.column(*self.pt(x,y,z),r*self.unit,h*self.unit,color,sides)

    def beam(self,a,b,w,color,d=None):
        """An oriented prism for braces. Avoid importing Blender for headless geometry checks."""
        x,y,z=a
        dx,dy,dz=(p-q for p,q in zip(b,a))
        horizontal=hypot(dx,dz)
        if horizontal<1e-6:
            self.box(x,y+dy/2,z,w,abs(dy),d or w,color)
            return
        c,s=dx/horizontal,dz/horizontal
        length=hypot(horizontal,dy)
        v,u=dy/length,horizontal/length
        sides=[(i*w/2,j*(d or w)/2) for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))]
        # The start face points against the direction of travel.
        def ring(p):
            return [self.pt(p[0]-s*f-c*v*g,p[1]+u*g,p[2]+c*f-s*v*g) for f,g in sides]
        self.m.prism(ring(a),ring(b),color)

    def ring(self,x,y,z,r,t,color,steps=36,start=0,end=tau):
        def p(a,rad):
            return x+cos(a)*rad,y,z+sin(a)*rad
        for i in range(steps):
            a=start+(end-start)*i/steps
            b=start+(end-start)*(i+1)/steps
            self.face([p(a,r),p(b,r),p(b,r+t),p(a,r+t)],color)


def glazing(i,j,seed=0):
    """Deterministic alternating panes, only a minority of rooms lit at night."""
    code=(i*41 + j*17 + i*j*7 + seed*13) % 29
    if code in (1,6,9,11,21):
        return 'warm:#a5abb1' if code%2 else 'lit:#7e99a5'
    return [GLASS,'window:#476878','window:#516b76','window:#365666','window:#607b84'][code%5]


def parapet(f,w,d,y,body=CHALK,roof=ROOF):
    f.box(0,y+.11,0,w+.28,.26,d+.28,body,roof)
    for side in (-1,1):
        f.box(0,y+.42,side*(d/2-.04),w+.35,.48,.34,body)
        f.box(side*(w/2-.03),y+.42,0,.32,.48,d-.3,body)


def end_faces(f,w,d):
    for sign in (-1,1):
        yield f.local(sign*w/2,0,0,-90*sign),d


def long_faces(f,d):
    yield f.local(0,0,d/2)
    yield f.local(0,0,-d/2,180)
