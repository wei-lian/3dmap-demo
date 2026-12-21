"""Model in map units and Y-up coordinates. Blender uses (x, -z, y)."""
from math import cos, sin, tau


def ring(cx, cy, cz, rx, rz, n=16, phase=0):
    return [(cx + rx*cos(i*tau/n + phase), cy, cz + rz*sin(i*tau/n + phase)) for i in range(n)]


class Part:
    """A single editable mesh with corner colours, shared vertices and semantic finishes."""
    def __init__(self, name):
        self.name = name
        self.vertices, self.polys, self.paint = [], [], []
        self.index = {}

    def face(self, points, color):
        indices = []
        for x, y, z in points:
            point = (round(x, 5), round(-z, 5), round(y, 5))
            i = self.index.get(point)
            if i is None:
                i = self.index[point] = len(self.vertices)
                self.vertices.append(point)
            if i not in indices:
                indices.append(i)
        if len(indices) >= 3:
            self.polys.append(indices)
            self.paint.append(color)

    def prism(self, bottom, top, color, cap=None):
        self.face(bottom, color)
        self.face(top[::-1], cap or color)
        for i in range(len(bottom)):
            self.face([bottom[i-1], top[i-1], top[i], bottom[i]], color)

    def box(self, center, size, color, cap=None):
        x,y,z = center
        w,h,d = (v/2 for v in size)
        def rect(v):
            return [(x-w,v,z-d),(x+w,v,z-d),(x+w,v,z+d),(x-w,v,z+d)]
        self.prism(rect(y-h), rect(y+h), color, cap)

    def column(self, x, y, z, r, h, color, n=12, taper=1):
        self.prism(ring(x,y,z,r,r,n),ring(x,y+h,z,r*taper,r*taper,n),color)

    def slab(self, x, y, z, w, d, color):
        self.face([(x-w/2,y,z-d/2),(x-w/2,y,z+d/2),(x+w/2,y,z+d/2),(x+w/2,y,z-d/2)], color)

    def beam(self, start, end, width, color, depth=None):
        # Strut perpendicular to its own axis, including inclined glazing bars.
        from mathutils import Vector
        a,b = Vector(start),Vector(end)
        axis = (b-a).normalized()
        side = axis.cross(Vector((0,1,0) if abs(axis.y)<.97 else (1,0,0))).normalized()
        normal = side.cross(axis)
        points = [side*(i*width/2)+normal*(j*(depth or width)/2)
                  for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))]
        self.prism([a+p for p in points],[b+p for p in points],color)
