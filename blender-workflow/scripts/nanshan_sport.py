"""Athletics, terraced sports centre, campus paving and planted forecourt."""
from math import pi, cos, sin
from nanshan_garden import garden
from nanshan_entry import METAL, STEEL, paired_doors, safety_rails
from nanshan_mesh import Frame, WHITE, STONE, SHADOW, ROOF, DARK, CHALK, GLASS, CYAN, join_seams

LINE='#f5f0d9'
LANE='#c95644'
BORDER='#e9ded0'
FENCE='#28494d'


def site(mesh,data):
    x,z=data['origin']
    return Frame(mesh,x,data['turf'],z,0,data['unit'])


def rectangle(f,w,d,y=.07,t=.14,color=LINE):
    for side in (-1,1):
        f.slab(side*w/2,y,0,t,d+t,color)
        f.slab(0,y,side*d/2,w,t,color)


def football(f,w,d,full=False):
    """Pitch, striped mowing pattern, line markings, two goals and penalty areas."""
    f.box(0,-.063,0,w+.7,.144,d+.95,'#548847')
    for i in range(14):
        f.slab(w*(i-6.5)/14,.028,0,w/14+.02,d,'#84ad5a' if i%2 else '#78a555')
    rectangle(f,w,d)
    f.slab(0,.071,0,.16,d,LINE)
    f.ring(0,.072,0,9.15 if full else 4.2,.15,LINE)
    f.post(0,.04,0,.21,.05,LINE)
    for side in (-1,1):
        goal=7.32 if full else 4.25
        height=2.44 if full else 2.07
        g=f.local(side*w/2,0,0,0 if side==1 else 180)
        length,span=(16.5,40.3) if full else (6.12,15.8)
        for k in (-1,1):
            g.slab(-length/2,.069,k*span/2,length,.15,LINE)
            g.box(.08,height/2,k*goal/2,.15,height,.15,WHITE)
            g.beam((0,height,k*goal/2),(1.55,0,k*goal/2),.083,WHITE)
            if full:
                g.slab(-2.75,.069,k*9.16,5.5,.16,LINE)
        g.slab(-length,.069,0,.14,span,LINE)
        g.box(.08,height,0,.15,.16,goal+.13,WHITE)
        if full:
            g.slab(-5.5,.069,0,.16,18.32,LINE)
            g.post(-11,.051,0,.18,.035,LINE)
            g.ring(-11,.073,0,9.15,.14,LINE,18,pi-.91,pi+.91)


def running_track(mesh,data):
    x,z,w,d=data['track']
    u=data['unit']
    f=Frame(mesh,x,data['turf']+.23,z,0,u)
    half_straight=42.195
    radius=36.5
    def capsule(r):
        return [(r*cos(a),offset+r*sin(a)) for base,offset in ((pi,-half_straight),(0,half_straight))
                for a in [base+pi*i/48 for i in range(49)]]
    f.box(0,-.15,0,w/u,.22,d/u,'#8fae67')
    f.volume(capsule(radius+10.41),-.26,.27,BORDER)
    f.volume(capsule(radius+9.76),.01,.036,LANE,'#c65243')
    for k in range(9):
        r=radius+k*1.22
        f.ring(0,.085,-half_straight,r,.111,LINE,48,pi,2*pi)
        f.ring(0,.085,half_straight,r,.111,LINE,48,0,pi)
        for side in (-1,1):
            f.slab(side*(r+.054),.085,0,.108,half_straight*2,LINE)
    for k in range(8):
        r=radius+(k+.5)*1.22
        a=k*1.22*pi*2/r
        f.slab(-r,.086,30,1.16,.13,LINE)
        f.local(r*cos(a),0,half_straight+r*sin(a),a*180/pi).slab(0,.086,0,1.21,.16,LINE)
    football(f.local(0,.06,0,90),105,68,True)
    for side in (-1,1):
        for u0 in (-18,17):
            f.box(u0,.52,side*61,5.91,.93,2.81,'#316aa2','#6497cc')
        f.slab(2,.072,side*65,3,23,'#de8864')
        f.slab(-10,.072,side*71,14,3.8,'#ddaf80')
    for x0 in (-49.5,49.5):
        for z0 in (-72,72):
            f.post(x0,-.05,z0,.19,23,SHADOW,8)
            f.box(x0,23,z0,1.23,1.68,4.34,DARK)
            f.box(x0-.63*(1 if x0>0 else -1),23,z0,.22,1.44,4.09,'lit:#f8eed3')


def fence(f,w,d,height):
    for sign in (-1,1):
        for length,g in [(w,f.local(0,0,sign*d/2)),(d,f.local(sign*w/2,0,0,90))]:
            for k in range(round(length/4)+1):
                g.box(-length/2+k*length/round(length/4),height/2,0,.087,height,.084,FENCE)
            for y in (.7,height):
                g.box(0,y,0,length,.072,.082,FENCE)


def tennis(f,w,d):
    f.slab(0,.028,0,w,d,'#ce624f')
    f.slab(0,.045,0,23.77,10.97,'#249f89')
    rectangle(f,23.77,10.97)
    for side in (-1,1):
        f.slab(0,.071,side*4.12,23.77,.116,LINE)
        f.slab(side*6.4,.071,0,.114,8.26,LINE)
        f.post(0,.06,side*5.94,.094,1.12,FENCE,6)
    f.slab(0,.072,0,12.8,.13,LINE)
    f.box(0,.64,0,.056,1.04,11.99,FENCE)
    f.box(0,1.16,0,.081,.079,11.99,WHITE)
    fence(f,w,d,3.55)


def basketball(f,w,d):
    f.slab(0,.038,0,w,d,'#d85945')
    f.slab(0,.046,0,28,15,'#27a284')
    rectangle(f,28,15)
    f.slab(0,.078,0,.119,15,LINE)
    f.post(0,.046,0,1.77,.019,'#d65d46',28)
    f.ring(0,.077,0,1.77,.11,LINE,28)
    for side in (-1,1):
        g=f.local(side*14,0,0,0 if side==1 else 180)
        g.slab(-2.89,.063,0,5.76,4.92,'#d75a46')
        for k in (-1,1):
            g.slab(-2.89,.079,k*2.45,5.74,.11,LINE)
        g.slab(-5.81,.076,0,.12,4.95,LINE)
        g.ring(-5.81,.079,0,1.8,.117,LINE,16,pi*.5,pi*1.5)
        g.ring(-.15,.079,0,6.72,.121,LINE,32,pi*.5,pi*1.5)
        g.box(1.39,1.37,0,.25,2.73,.31,'#187269')
        g.beam((1.4,2.66,0),(-1.08,3.32,0),.24,'#197e78')
        g.box(-1.08,3.63,0,.12,1.08,1.83,WHITE)
        g.ring(-1.46,3.05,0,.24,.068,'#db4633',12)


def curtain_bay(f,width,height,panes):
    """Slim recessed lights between a deeper sill and head, seen from the inner court."""
    f.panel(0,0,0,width,height,GLASS)
    for k in range(1,panes):
        f.box((k/panes-.5)*width,0,.051,.073,height,.127,METAL)
    f.box(0,height*.236,.078,width,.081,.092,STEEL)
    for side in (-1,1):
        f.box(0,side*height/2,.053,width+.1,.147,.216,STONE)


def stands(f):
    """West grandstand. Stepped green flanks, five seating bays and open press canopy."""
    for z in (165,307):
        for j in range(27):
            h=.48+j*.44
            x=115.84+j*1.031
            f.box(x,h/2,z,1.034,h,42,'#bbbb9e','#dad9c7')
            for k in range(4):
                start=-20.86+10.5*k
                depth=1.74+min(8.49,((3*k+5*j)%7)*.83+j*.19)
                f.slab(x,h+.026,z+start+depth/2,1.045,depth,'#98a960' if k%2 else '#b0b15b')
        for end in (-21,21):
            f.beam((115,.31,z+end),(143,12.2,z+end),.59,WHITE,.65)
    for i in range(12):
        x,y=117.01+i*.93,.49+i*.49
        f.box(x,y/2,236,.94,y,83.8,'#ddded9',WHITE)
        for j in range(5):
            z=236+16.51*(j-2)
            f.box(x,y+.19,z,.66,.31,14.07,'#296093','#4084b7')
            f.box(x+.33,y+.41,z,.115,.56,14.07,'#215886')
            for k in range(18):
                f.slab(x,y+.357,z-6.71+k*.785,.59,.058,'#275579')
    f.box(133.21,5.77,236,11.82,11.55,96,CHALK)
    f.box(128.24,8.92,236,2.16,4.54,87.7,'#52636d')
    for k in range(12):
        g=f.local(126.93,9.09,196.4+k*7.21,90)
        g.box(0,0,-.24,6.87,3.46,.38,SHADOW)
        curtain_bay(g,6.87,3.46,4)
        f.box(121.86,11.437,196.4+k*7.21,10.54,.23,.24,STONE)
        f.box(119.71,11.301,196.4+k*7.21,2.87,.084,.152,'lit:#d9dcd8')
    for z in (193.64,212,228.51,245.02,261.53,278.2):
        f.box(125.24,8.51,z,.56,6.67,.87,STONE)
    for k in range(4):
        z=236+16.51*(k-1.5)
        for i in range(12):
            f.box(117.24+i*.93,.607+i*.49,z,.47,.242,2.34,STONE)
        for a in (117,120.43,123.86,126.95):
            f.box(a,1.065+(a-117)*.527,z,.063,1.18,.061,STEEL)
        f.beam((116.95,1.629,z),(127,6.926,z),.075,METAL)
    f.box(128.65,11.87,236,23.25,.78,95,WHITE,'#a5ae68')
    f.box(116.81,11.82,236,.68,1.08,95.23,WHITE)
    f.box(132.25,12.43,235,3.96,.42,32,WHITE,GLASS)


def railings(f,w,d,y):
    """Low white coping around the edge of a planted rooftop."""
    for s in (-1,1):
        f.box(0,y+.18,s*(d-.25)/2,w,.52,.26,WHITE)
        f.box(s*(w-.25)/2,y+.18,0,.26,.52,d-.53,WHITE)


def sports_center(mesh,data):
    f=site(mesh,data)
    # Elevated platforms wrap two light wells. A tiled court is visible underneath.
    f.box(185,.125,237,135,.26,184,'#80949d')
    for i in range(12):
        f.slab(147+i*9.27,.264,237,.49,183.9,'#b6aaa0')
    for i in range(19):
        f.slab(198,.266,151+i*9.67,108,.43,'#bcafa4')
    stands(f)
    for x,z,w,d,h in data['terraces']:
        frame=f.local(x,0,z)
        frame.box(0,h-.42,0,w,.84,d,WHITE,'#a9ae69' if h>8 else '#50813d')
        count=round(w/7.5)
        for k in range(count+1):
            for side in (-1,1):
                u=(k/count-.5)*(w-.98)
                frame.box(u,h*.5,side*(d/2-.81),.64,h-.09,.71,STONE)
        if d>70 and w>30:
            for i in range(1,10):
                for side in (-1,1):
                    frame.box(side*(w/2-.48),h*.5,(.5-i/10)*d,.76,h,.64,WHITE)
            railings(frame,w,d,h)
        elif w<40:
            # Two galleries wrap the open transit court, with glazing recessed behind the piers.
            frame.box(0,h*.43,0,w-4.34,h*.83,d-5.37,DARK,ROOF)
            frame.box(0,h*.49,0,w-.36,.73,d-.53,STONE)
            for side in (-1,1):
                for height in (h*.26,h*.72):
                    opening=frame.local(0,height,side*(d/2-2.58),0 if side>0 else 180)
                    curtain_bay(opening,w-4.55,h*.32,round((w-4.55)/1.63))
                gallery=frame.local(0,h*.49+.93,side*(d/2-.24),0 if side>0 else 180)
                safety_rails(gallery,w-.44,0,0,round(w/1.96))
    # Lift tower overlooking the north courtyard and the two tennis decks.
    f.box(165,9.67,197,7.35,19.26,7.27,WHITE,SHADOW)
    for j in range(6):
        f.box(165,2.01+j*2.91,197,7.47,1.15,6.94,GLASS)
    f.box(164,6.21,211,5.61,.43,26,WHITE,'#c3c9b2')
    for z in (207,222):
        f.box(164,3.05,z,.72,6.1,.72,WHITE)
    for s in (-1,1):
        safety_rails(f.local(164+2.72*s,6.99,211,90),25.95,0,0,14)
    # Green roof over the length of the south gallery. The upper landing reaches the stairs.
    f.box(209,3.51,258.3,78,6.75,16.67,CHALK)
    for i in range(12):
        court=f.local(174+i*6,0,249.91,180)
        curtain_bay(court.local(0,3.6),5.23,4.93,4)
        if i in (1,7,10):
            paired_doors(court.local(0,.295,.195),4.46,3.25,detail=False)
    f.box(192.95,9.31,258,22.9,5.22,16.03,'#537438','#427533')
    railings(f.local(192.95,0,258),22.9,16.03,11.92)
    f.local(194,8.71,249.89,180).panel(0,0,0,4.91,3.59,GLASS)
    f.slab(226.31,6.91,258.3,42.37,15.77,'#427539')
    for i in range(28):
        height=6.89+(i+1)*(12.04-6.89)/28
        f.box(194,height-.25,250.16-i*.377,5.1,.51,.38,STONE,CHALK)
    for side in (-1,1):
        x=194+2.53*side
        f.beam((x,7.37,250.65),(x,12.62,239.76),.24,WHITE,1.22)
        f.box(x,4.53,245,.41,9.1,.53,STONE)
        x-=.19*side
        for i in range(8):
            f.box(x,7.53+.736*i,250.44-i*1.508,.078,1.064,.081,METAL)
        f.beam((x,8.04,250.44),(x,13.192,239.884),.084,STEEL)
    outlines={}
    for pitch in data['pitches']:
        game=pitch['game']
        top=pitch['level']
        w,d=pitch['w']/data['unit'],pitch['d']/data['unit']
        x=(pitch['x']-data['origin'][0])/data['unit']
        z=(pitch['z']-data['origin'][1])/data['unit']
        q=f.local(x,top,z,90 if w<d else 0)
        length,width=max(w,d),min(w,d)
        if game=='tennis':
            tennis(q,length,width)
        elif game=='basketball':
            basketball(q,length,width)
        else:
            football(q,length-3,width-3)
        if game!='tennis':
            bounds=outlines.setdefault(game,[])
            bounds.append((x-w/2,z-d/2,x+w/2,z+d/2,top))
    # The perimeter rails sit beyond the end lines, including both terminal basketball courts.
    for game,bounds in outlines.items():
        left=min(p[0] for p in bounds)
        right=max(p[2] for p in bounds)
        near=min(p[1] for p in bounds)
        far=max(p[3] for p in bounds)
        field=f.local((left+right)/2,bounds[0][-1],(near+far)/2)
        fence(field,right-left+1.01,far-near+.84,4.56 if game=='basketball' else 4.78)
    for x,z,y in [(226,163,11.21),(226,194,11.21),(226,225,11.21),
                  (172,270,6.89),(209.51,295,6.89),(245.76,322,6.89)]:
        f.post(x,y,z,.13,9.12,SHADOW,6)
        f.box(x,y+9.12,z,.59,.84,2.11,WHITE)


def hedge(f,line):
    """A gently bevelled continuous border, following the curves seen from Chengnan Avenue."""
    def section(x,z,w,h):
        return [(x,.08,z-w/2),(x,.52,z-w/2),(x,h,z-w*.39),
                (x,h+.06,z+w*.37),(x,.5,z+w/2),(x,.08,z+w/2)]
    rows=[section(*p) for p in line]
    f.face(rows[0][::-1],'#654a35')
    f.face(rows[-1],'#663a28')
    for j,(a,b) in enumerate(zip(rows,rows[1:])):
        for i in range(len(a)):
            tone=('#704831' if i in (0,1,5) else
                  ['#964d3b','#984a35','#9d5138','#925038','#995337'][(j+i)%5])
            f.face([a[i-1],a[i],b[i],b[i-1]],tone)


def forecourt(f,data):
    arc=data['gateArc']
    cx,cz=arc['center']
    entry=f.local(cx,0,cz,arc['axis'])
    # The median ends before the open apron. Inlaid circular pavers mark two of the bays.
    entry.box(-28,.183,0,11.91,.48,22.88,'#74797b')
    entry.box(1,.294,0,47,.53,5.21,'#bfbaa6','#7da74f')
    entry.box(52,.205,0,37,.41,38.4,'#74797b')
    entry.box(28,.212,0,12,.416,22.77,'#74797b')
    for side in (-1,1):
        entry.box(0,.231,side*7,46,.39,8.81,'#757b7d')
        entry.box(0,.29,side*2.6,45,.48,.19,'#d1c9b9')
        entry.box(0,.261,side*11.47,47,.47,.31,'#d1c8ac')
        entry.post(55,.415,side*8.64,2.55,.021,'#ada99f',22)
        entry.post(55,.436,side*8.64,.38,.019,'#666864',10)
        for i in range(7):
            entry.post(i*4.05-12,.43,side*10.7,.12,.68,'#b2b6a8',7)
        # Twin street lamps set back in the planting, with fine circular brackets.
        lamp=entry.local(-12,0,side*25.5)
        lamp.post(0,.02,0,.14,10.32,'#b6b7b0',8)
        lamp.post(0,.1,0,.28,1.21,'#898f89',8)
        lamp.ring(0,9.14,0,.7,.095,STONE,14)
        for end in (-1,1):
            lamp.beam((0,10,0),(0,9.13,.77*end),.067,STONE)
            lamp.box(0,9.11,.74*end,.32,.18,.29,'lit:#efeddc')
    for row in data['entryBeds']:
        hedge(entry,row)
    # Short stretches of curved service lane follow the inner faces of both wings.
    for side in (-1,1):
        a,b=(22,88) if side==1 else (-88,-22)
        entry.ring(0,.284,0,42.8,7.28,'#727777',24,a*pi/180,b*pi/180)
        entry.ring(0,.316,0,43.03,.11,'#ddd4ba',24,a*pi/180,b*pi/180)
        entry.ring(0,.316,0,49.81,.11,'#ddd4ba',24,a*pi/180,b*pi/180)
        for j in range(7):
            angle=side*(45+6.35*j)
            entry.local(angle=angle).slab(48.42,.315,0,2.74,.12,'#d5d1ba')


def campus_grounds(mesh,data):
    """Paved courtyards, bridge parapets, banks and the two divided entry lanes."""
    u=data['unit']
    for j,b in enumerate(data['aprons']):
        r=Frame(mesh,b['x'],data['turf'],b['z'],b['angle'])
        color={'stone':'#c5c3b7','plaza':'#d4d0bf','path':'#d7cdad'}[b['finish']]
        r.box(0,.024+j%37*.0011,0,b['w'],.092,b['d'],color)
    f=site(mesh,data)
    # A common edge between water polygons is open water, not two coincident banks.
    shore=set()
    for poly in data['water']:
        for a,b in zip(poly,poly[1:]+poly[:1]):
            shore.symmetric_difference_update([tuple(sorted((tuple(a),tuple(b))))])
    shore.discard(tuple(sorted(map(tuple,data['outlet']))))
    for (x,z),(v,w) in sorted(shore):
        center=Frame(mesh,(x+v)*.5,data['turf'],(z+w)*.5)
        center.beam(((x-v)*.5,.05,(z-w)*.5),((v-x)*.5,.05,(w-z)*.5),.83,'#acc4a1',.17)
    for bridge in data['bridges']:
        r=Frame(mesh,bridge['x'],data['roadSurface']-.025,bridge['z'],bridge['angle'],u)
        width,depth=bridge['w']/u,bridge['d']/u
        r.box(0,-.24,0,width,.5,depth,STONE,CHALK)
        for sign in (-1,1):
            z=sign*depth*.5
            r.box(0,.93,z,width,.14,.19,WHITE)
            r.box(0,.45,z,width,.08,.08,DARK)
            count=round(width/2)
            for k in range(count+1):
                r.box(width*(k/count-.5),.5,z,.18,1.05,.19,WHITE)
    forecourt(f,data)
    garden(mesh,f,data)
    join_seams(mesh)
