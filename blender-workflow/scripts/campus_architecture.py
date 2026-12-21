"""Eight editable campus shells. Storeys and plan dimensions follow the map data."""
from math import cos, sin, pi, tau
from random import Random
import json
from pathlib import Path
from campus_mesh import ring

STONE = '#e4dfcf'
PALE = '#f1ebdb'
FRAME = '#344b5c'
ROOF = '#426173'
BRONZE = '#ba764d'
SASH = '#506274'
EMPHASIS = 'accent:#ffffff'


def elevations(m, w, d, height, kind, floors):
    """Alternate mullions, deep reveals, transoms and floor courses on all elevations."""
    colors = {
        'library': ('#a56649','#996149'), 'lab': ('#647887','#4a6174'),
        'dorm': ('#cd8862','#af6b50'), 'class': ('#e0cba5','#b6a784'),
        'food': ('#7a9b96','#4d7d7f'), 'hall': ('#b1634b','#8d5646'),
        'east': ('#96a7b3','#64788b'), 'west': ('#c69270','#a26a58'),
    }
    body, shadow = colors[kind]
    rng = Random(1823+int(w)+int(d))
    m.box((0,height/2,0),(w,height,d),body)
    m.box((0,1.2,0),(w+2.4,2.4,d+2.4),'#919899')
    for face in range(4):
        length, dist = (w,d/2) if face%2==0 else (d,w/2)
        nx,nz = [(0,1),(1,0),(0,-1),(-1,0)][face]

        def pos(u, y, shift):
            return nx*(dist+shift)+nz*u, y, nz*(dist+shift)-nx*u

        def box(x, y, inset, width, h, depth, tint):
            size = (width,h,depth) if face%2==0 else (depth,h,width)
            m.box(pos(x,y,inset),size,tint)

        def rect(x,y,offset,width,h,c):
            m.face([pos(x+i*width/2,y+j*h/2,offset)
                    for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))],c)

        spacing = 13.4 if kind=='dorm' else 11.2 if kind in ('class','hall','food') else 10.6
        count = max(4,round((length-6)/spacing))
        dx = (length-6)/count
        for i in range(floors):
            y = 14*i
            box(0,y+1,.75,length+2,1.6,1.85,STONE if i else '#a1a7a7')
            # Real strips of recessed glazing separated by mullions. No coplanar ink.
            box(0,y+8,.36,length-5,9.5,.86,FRAME)
            for j in range(count):
                x = (j+.5-count/2)*dx
                shade = rng.random()
                c = rng.choice(['warm:#ffe2a8','warm:#ffd392','warm:#ffedcb']) if shade<.27 else (
                    rng.choice(['cool:#98cfed','cool:#b4dcf1']) if shade<.55 else
                    rng.choice(['window:#48758b','window:#658fa2','window:#3c6279']))
                pane = dx-(2.15 if kind=='dorm' else 1.38)
                rect(x,y+7.23,.87,pane,6.25,c)
                rect(x,y+11.54,.88,pane,1.65,'window:#7599ad')
                rect(x,y+7.2,.98,.42,6.45,SASH)
                if (i+j+face)%4==0:
                    rect(x,y+9.65,1,pane,.85,'#b5b3a7')
            box(0,y+3.24,1.01,length-3,.66,2.45,PALE)
            if kind=='dorm' and face%2==0 and i:
                box(0,y+2.1,2.6,length-4,1.12,5.7,STONE)
                box(0,y+5.5,5.12,length-5,.47,.59,FRAME)
                box(0,y+4.1,5.05,length-5,1.95,.5,'#6e8b95')
                for j in range(count+1):
                    box((j-count/2)*dx,y+4.25,4.15,.57,3.18,2.8,PALE)
        for j in range(count+1):
            x=(j-count/2)*dx
            big = j in (0,count) or j%3==0
            if not big and kind in ('class','west'):
                box(x,height*.5,1.29,.7,height-1,1.14,shadow)
                continue
            box(x,height*.5,1.25,2.3 if big else .8,height,3 if big else 1.72,
                STONE if big or kind in ('hall','food') else body)
            if big and kind in ('lab','east','hall'):
                box(x,height*.5,2.92,.56,height-3,.37,BRONZE)
        box(0,height-1.2,1.32,length+3,1.5,3.1,shadow)
        box(0,height+1,1.3,length+6,2.23,3.6,PALE)
        box(0,height+2.35,2.81,length+7,1.84,1.82,EMPHASIS)
        box(0,height+3,1.02,length+5,.46,1.68,FRAME)
    m.box((0,height+.54,0),(w,1.5,d),'#677f8b')


def portico(m, w, d, kind, height):
    z=d/2
    classic=kind=='library'
    width = 68 if classic else min(w*.43,52)
    for i in range(5):
        m.box((0,.39+i*.76,z+10-i*1.44),(width+7-i*1.8,.78,18-i*2),'#bdc2b9')
    m.box((0,10,z+3),(width-3,13.7,5.1),FRAME)
    for j in range(6):
        x=(j-2.5)*(width-6)/6
        m.box((x,9.3,z+5.77),((width-6)/6-.62,10.8,.49),'warm:#f4c889' if j in (2,3) else 'window:#7fa4ae')
        if j in (2,3):
            m.box((x*.22,9,z+6.34),(.27,2.72,.5),PALE)
    top=height-4 if classic else 17
    for side in (-1,1):
        for i in range(3 if classic else 1):
            x=side*(width/2-3-i*9.6)
            m.column(x,2,z+11,2.15 if classic else 1.04,top-2,STONE,12,.91)
            for y in (3,top-2):
                m.box((x,y,z+11),(5.3,3,5.3),PALE)
    m.box((0,top,z+7.6),(width+5,3.4,17.2),STONE)
    m.box((0,top+1.92,z+7.6),(width+7,.78,18.7),ROOF)
    m.box((0,top-1.78,z+15.8),(width+3,.68,.93),'lit:#ffdb96')
    if classic:
        m.box((0,top+3.7,z+9),(width+1,3.4,13.8),PALE)
        m.box((0,top+5.54,z+16),(width+3,1.1,1.1),EMPHASIS)
        # A stone entablature and sculpted triangular pediment.
        for side,depth in ((1,16.43),(-1,6.2)):
            tri=[(-width/2,top+5.95,z+depth),(width/2,top+5.95,z+depth),(0,top+15.8,z+depth)]
            m.face(tri if side==1 else tri[::-1],STONE)
        for side in (-1,1):
            m.beam((side*(width/2+1.7),top+5.75,z+11),(0,top+16.6,z+11),12.6,PALE,2.8)
    else:
        m.box((0,top+.6,z+16.38),(width+5,1,1.15),BRONZE)


def clock_tower(m, h):
    """Projected clock bezels, glazed bell stage, stepped bronze cap and four roof hips."""
    m.box((0,h+6,0),(44,12,40),STONE)
    m.box((0,h+24,0),(36,42,36),'#bd8860')
    for rise, size, thickness, color in [(7,46,2,FRAME),(10,43,3,PALE),(40,39,2.6,STONE),
                                          (43,43,2,PALE),(45,45,2.1,FRAME)]:
        m.box((0,h+rise,0),(size,thickness,size),color)
    for x in (-1,1):
        for z in (-1,1):
            m.box((x*16.7,h+25,z*16.7),(4,30,4),STONE)
            m.box((x*16.7,h+37.7,z*16.7),(5,3,5),PALE)
    for nx,nz in ((0,1),(1,0),(0,-1),(-1,0)):
        def p(x,y,offset):
            return (nz*x+nx*offset,h+25+y,nz*offset-nx*x)
        for r,dep,c in ((13,18.18,STONE),(11.85,18.42,FRAME),(10.3,18.7,'lit:#ffe5a6')):
            m.face([p(r*cos(tau*i/32),r*sin(tau*i/32),dep) for i in range(32)],c)
        for i in range(12):
            x,y=cos(i*pi/6),sin(i*pi/6)
            m.beam(p(x*7.6,y*7.6,18.93),p(x*9.74,y*9.74,18.93),.83,FRAME,.35)
        m.beam(p(0,0,19.17),p(-4.5,3.5,19.17),1.07,'#273949',.46)
        m.beam(p(0,0,19.29),p(3.5,6.77,19.29),.75,'#273949',.36)
        m.face([p(1.32*cos(tau*i/12),1.32*sin(tau*i/12),19.61) for i in range(12)],BRONZE)
    def rim(r,y):
        return [(a*r,h+y,b*r) for a,b in ((-1,-1),(1,-1),(1,1),(-1,1))]
    m.prism(rim(24,46), rim(15.2,50),'#507c83')
    m.prism(rim(15.3,50),rim(3.75,65),'#345461')
    for x in (-1,1):
        for z in (-1,1):
            m.beam((x*24,h+46,z*24),(x*15,h+50.6,z*15),1.02,'#719899')
            m.beam((x*15,h+50.6,z*15),(x*3,h+65,z*3),1.06,'#719899')
    m.box((0,h+65.75,0),(8.8,2,8.8),'#b69263')
    m.column(0,h+66,0,.7,9,'#efc785',8,.2)


def vault(m,w,d,h,kind):
    """Curved standing-seam roof. Close the end caps along the full profile."""
    base=h+3
    depth=d*.5+3.6
    x=w/2+4
    n=16
    def arc(i):
        t=2*i/n-1
        return base+1+(1-t*t)*(13 if kind=='food' else 17),depth*t
    for i in range(n):
        a,b=arc(i),arc(i+1)
        m.face([(-x,*a),(-x,*b),(x,*b),(x,*a)],'#5f9896' if i%3 else '#6ba7a5')
        for s in (-1,1):
            verts=[(s*x,base,a[1]),(s*x,a[0],a[1]),(s*x,b[0],b[1]),(s*x,base,b[1])]
            m.face(verts if s==1 else verts[::-1],'window:#4d7d8a')
            m.beam((s*x,*a),(s*x,*b),1.02,EMPHASIS)
        if i%2==0:
            m.box((0,a[0]+.23,a[1]),(2*x,.51,.67),'#426678')
    m.face([(-x,base,-depth),(x,base,-depth),(x,base,depth),(-x,base,depth)],FRAME)
    for s in (-1,1):
        m.box((0,base+.51,s*depth),(w+8,1.12,1.1),PALE)


def plant_room(m,w,d,h,kind):
    x=(-1 if kind in ('class','lab','dorm') else 1)*w*.27
    m.box((x,h+5.4,-d*.18),(w*.28,9.1,d*.36),STONE)
    m.box((x,h+10.71,-d*.18),(w*.3,1.75,d*.38),FRAME)
    for i in range(3):
        m.box((x,h+4+i*1.7,.32),(w*.18,.79,.69),ROOF)
    for side in (-1,1):
        m.box((x+side*w*.071,h+12.04,-d*.18),(w*.095,1.23,d*.2),'#b4bebc')
        m.column(x+side*w*.071,h+12.64,-d*.18,2.83,.4,FRAME)
    for i in range(4):
        for j in range(3):
            a,b=-x*.72+(i-1.5)*w*.095,(j-1)*d*.176
            m.box((a,h+2.25,b),(w*.091,1.87,d*.165),'#9eb8bf')
            m.slab(a,h+3.23,b,w*.085,d*.155,'#244565')
            m.slab(a,h+3.28,b,.23,d*.155,'#82aec6')
            m.slab(a,h+3.28,b,w*.085,.22,'#82aec6')
    if kind in ('lab','east'):
        for s in (-1,1):
            x=s*w*.337
            m.box((x,h*.51,d*.5+2.61),(12,h+2,4.5),FRAME)
            for i in range(int(h/14)):
                m.box((x,14*i+7,d*.5+5),(9.6,11,.49),'window:#55839a' if i%2 else 'warm:#ffdc95')
            for i in range(-1,2):
                m.box((x+4*i,h*.5,d*.5+5.86),(.91,h+1,1.7),PALE)
            m.box((x,h+1,d*.5+3.11),(14,2.2,9),STONE)


def build_architecture(make):
    from campus_sport import track, court, gate
    track(make('track'))
    court(make('court'))
    gate(make('gate'))
    base=Path(__file__).resolve().parents[2]/'src/views/campus'
    data=json.loads((base/'campuses.json').read_text(encoding='utf-8'))['nanshan']
    operations=json.loads((base/'operations.json').read_text(encoding='utf-8'))
    for profile,(_,_,w,d) in zip(operations['profiles'],data['buildings'],strict=True):
        kind, floors = profile['id'],profile['floors']
        m = make('shell_'+kind)
        h = floors*operations['floorHeight']
        elevations(m,w,d,h,kind,floors)
        portico(m,w,d,kind,h)
        if kind=='library':
            clock_tower(m,h)
        elif kind in ('hall','food'):
            vault(m,w,d,h,kind)
        else:
            plant_room(m,w,d,h,kind)
