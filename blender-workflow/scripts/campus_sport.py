"""Reusable athletic field, hard courts and gate complex for the web map."""
from math import cos, sin, pi, tau
from campus_mesh import ring

PAINT = '#f7f0d7'


def track(m):
    # The straight joins of both semi-circles are 37 units long.
    def oval(r, y):
        return [(r*cos(i*pi/30 + j*pi), y, r*sin(i*pi/30 + j*pi)+(1-2*j)*18.5)
                for j in range(2) for i in range(31)]
    def arc_line(a, b, tint):
        for i in range(len(a)):
            m.face([a[i-1],b[i-1],b[i],a[i]],tint)
    m.prism(oval(65.5,0),oval(65.5,1.5),'#a74d3d','#be624e')
    for i in range(7):
        radius = 64.8-2.65*i
        arc_line(oval(radius,1.65),oval(radius-.36,1.65),PAINT)
    m.face(oval(48,1.68)[::-1],'#418560')
    for j in range(-3,4,2):
        m.slab(0,1.77,j*13,60,13,'#4b9565')
    for i in range(4):
        m.slab(56.9,1.87,-15+i*1.5,15.8,.45,PAINT)
    for s in (-1,1):
        m.slab(s*30,1.9,0,.61,104.4,PAINT)
        m.slab(0,1.9,s*52,60.42,.61,PAINT)
        for size,depth in ((34,15),(16,6)):
            m.slab(0,1.9,s*(52-depth),size,.58,PAINT)
            for side in (-1,1):
                m.slab(side*size/2,1.9,s*(52-depth/2),.58,depth,PAINT)
        for x in (-5,5):
            m.column(x,1.88,s*52,.27,4.17,PAINT,6)
            m.beam((x,1.9,s*55.4),(x,6,s*52),.25,PAINT)
        m.box((0,6.1,s*52),(10.52,.51,.48),PAINT)
    m.slab(0,1.9,0,60,.6,PAINT)
    arc_line(ring(0,1.92,0,9.1,9.1,32),ring(0,1.92,0,8.5,8.5,32),PAINT)
    m.column(0,1.9,0,.78,.03,PAINT,12)


def court(m):
    # One doubles court, instanced over the original nine blocks.
    m.box((0,.62,0),(41.4,1.24,52.8),'#ae654c')
    m.slab(0,1.33,0,35.6,47.8,'#397b85')
    m.slab(0,1.34,0,27.2,42.2,'#327284')
    for s in (-1,1):
        for x in (11.5,13.6):
            m.slab(x*s,1.48,0,.41,42.6,PAINT)
        m.slab(0,1.48,21.1*s,27.5,.43,PAINT)
        m.slab(0,1.48,11.3*s,23.2,.4,PAINT)
        m.column(15*s,1.32,0,.25,2.65,'#f5e5c9',6)
    for y in (2,2.6,3.2):
        m.box((0,y,0),(30,.075,.08),'#63798a')
    m.slab(0,1.5,0,.4,22.6,PAINT)
    m.box((0,3.94,0),(30.5,.26,.23),PAINT)


def gate(m):
    for side in (-1,1):
        m.box((side*32,10.9,0),(12,21.8,13),'#c28d68')
        m.box((side*32,1.37,0),(14,2.74,14.2),'#838d92')
        m.box((side*32,20,0),(14,3.46,15),'#ebdfc0')
        for k in range(4):
            m.box((side*(28+k*2.5),11.66,0),(1.4,16,14.48),'#e1cfaf')
        m.box((side*20,5.8,0),(8.35,11.6,10.24),'#506f7a')
        m.box((side*20,3,0),(9,6,11),'#d2c6b5')
        m.box((side*20,11.6,0),(10.5,1,12.5),'#e5dbba')
        for k in (-1,1):
            m.box((side*20,8.41,k*5.27),(6.9,4.1,.58),'warm:#f5c482')
    m.box((0,24.25,0),(82,5.45,14.9),'#475d69')
    m.box((0,27.35,0),(91,.96,18.4),'#cd9f68')
    for k in (-1,1):
        m.box((0,22.67,k*7.5),(77,.58,1),'lit:#ffdc94')
        for i in range(-2,3):
            m.box((i*5,25,k*7.65),(3.46,2.27,.53),'#f0d9a4')
    m.box((0,28.4,0),(85,1.2,16),'#405b65')
    for k in (-1,1):
        m.beam((-41,29,k*7.5),(41,29,k*7.5),.9,'#82a9aa')
