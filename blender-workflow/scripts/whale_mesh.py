"""Small indexed surfaces for the campus guide. Metres, Y up, facing +Z."""
from math import sin, cos, tau, sqrt, pi
from functools import lru_cache


@lru_cache(maxsize=256)
def rgb(value):
    return tuple(int(value[i:i+2], 16)/255 for i in (1, 3, 5)) if isinstance(value, str) else value


def mix(a, b, t):
    t = min(1., max(0., t))
    return tuple(u + (v-u)*t for u, v in zip(rgb(a), rgb(b)))


def ramp(stops, t):
    for (lo, first), (hi, last) in zip(stops, stops[1:]):
        if t <= hi:
            return mix(first, last, (t-lo)/(hi-lo))
    return rgb(stops[-1][1])


def sub(a, b):
    return tuple(x-y for x, y in zip(a, b))


def cross(a, b):
    x, y, z = a
    u, v, w = b
    return y*w-z*v, z*u-x*w, x*v-y*u


def unit(v):
    length = sqrt(sum(n*n for n in v))
    if length < 1e-9:
        raise ValueError('Degenerate axis on the character')
    return tuple(n/length for n in v)


def spline(points, steps):
    """Uniform piecewise Catmull–Rom for a lock of hair, a ribbon or a stroke."""
    curve = []
    for i in range(len(points)-1):
        a, b = points[max(0, i-1)], points[i]
        c, d = points[i+1], points[min(len(points)-1, i+2)]
        for j in range(steps):
            t = j / steps
            curve.append(tuple(v + .5*t*(w-u + t*(2*u-5*v+4*w-x + t*(3*(v-w)+x-u)))
                               for u,v,w,x in zip(a,b,c,d)))
    return curve + [points[-1]]


class Part:
    """One pivot or one independently replaceable accessory. Points use rest coordinates."""
    def __init__(self, name, parent=None, pivot=(0., 0., 0.), outfit='', role='Base'):
        self.name, self.parent, self.pivot = name, parent, pivot
        self.outfit, self.role = outfit, role
        self.points, self.faces, self.colors = [], [], []
        self.accessory = ''

    def vertex(self, p, color):
        self.points.append(sub(p, self.pivot))
        self.colors.append(rgb(color))
        return len(self.points)-1

    def rings(self, loops, caps=True, flip=False):
        """Bridge adjacent loops. Separate end caps give the silhouette real thickness."""
        first = last = None
        for loop in loops:
            ring = [self.vertex(p, color) for p, color in loop]
            if last is None:
                first = ring
            else:
                assert len(last) == len(ring)
                for i in range(len(ring)):
                    face = (last[i-1], last[i], ring[i], ring[i-1])
                    self.faces.append(face[::-1] if flip else face)
            last = ring
        if caps:
            for ring in (first[::-1], last):
                # Average pole avoids a non-planar n-gon at the end of a tapered shape.
                def mean(src):
                    return tuple(sum(v)/len(ring) for v in zip(*(src[k] for k in ring)))
                point = mean(self.points)
                color = mean(self.colors)
                center = self.vertex(tuple(x+y for x,y in zip(point,self.pivot)), color)
                for i in range(len(ring)):
                    face = (ring[i-1], ring[i], center)
                    self.faces.append(face[::-1] if flip else face)

    def loft(self, rows, color, sides=32, form=None):
        """Bottom to top. Each row specifies Y, X/Z radii, then optional Z and X offsets."""
        def layer(i, row):
            y, w, d, z, x = (*row, 0, 0)[:5]
            for j in range(sides):
                ang = j*tau/sides
                p = (x + w*sin(ang), y, z + d*cos(ang))
                c = color(p, ang, i) if callable(color) else color
                yield form(p, ang, i) if form else p, c
        self.rings((layer(i, row) for i, row in enumerate(rows)))

    def ball(self, center, radius, color, sides=16, steps=10):
        x, y, z = center
        rx, ry, rz = radius
        rows = []
        for j in range(steps+1):
            a = (j/steps-.5)*(pi-.028)
            rows.append((y+ry*sin(a), rx*cos(a), rz*cos(a), z, x))
        self.loft(rows, color, sides)

    def tube(self, path, color, sides=10, steps=3, axis=(1,0,0)):
        """Transport an elliptical frame along a path without flipping the cross-section."""
        rows = spline(path, steps)
        rings = []
        for i, row in enumerate(rows):
            center = row[:3]
            tangent = unit(sub(rows[min(len(rows)-1,i+1)][:3], rows[max(i-1,0)][:3]))
            if abs(sum(x*y for x,y in zip(tangent,axis)))>.985:
                axis = (0,1,0) if abs(tangent[1]) < .92 else (0,0,1)
            across = unit(cross(axis,tangent))
            axis = cross(tangent,across)
            w = max(.00014, row[3])
            d = max(.00014, row[4]) if len(row)>4 else w
            loop = []
            for j in range(sides):
                a = j*tau/sides
                p = tuple(b+x*w*sin(a)+z*d*cos(a) for b,x,z in zip(center,axis,across))
                loop.append((p, color(p, a, i/(len(rows)-1)) if callable(color) else color))
            rings.append(loop)
        self.rings(rings)

    def stroke(self, path, width, color, sides=7, steps=3):
        self.tube([(*p, width) for p in path], color, sides, steps)

    def inset(self, x, y, w, h, skin, depth, dome, color, sides=28, steps=5, tilt=0):
        """Curved disk on an ellipsoid for the iris, catchlights, lashes and cheek tint."""
        def pt(r, a):
            px, py = w*cos(a)*r, h*sin(a)*r
            u, v = x+px*cos(tilt)-py*sin(tilt), y+py*cos(tilt)+px*sin(tilt)
            p = (u,v,skin(u,v)+depth+dome*(1-r*r))
            return p, color(px/w,py/h,r) if callable(color) else color
        loops = [[pt((i+1)/steps, j*tau/sides) for j in range(sides)] for i in range(steps)]
        center = self.vertex(*pt(0,0))
        for i in range(sides):
            self.faces.append((center,center+(i-1)%sides+1,center+i+1))
        self.rings(loops, caps=False, flip=True)
