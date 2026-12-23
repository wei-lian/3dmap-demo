"""White blouse, two blue straps, flared knife pleats, white socks and blue low shoes."""
from .pattern import (HIP,KNEE,ANKLE,NECK,SHOULDER,ELBOW,WRIST,KNUCKLE,SKIN,BLUE,INK,WHITE,
                      pi,tau,cos,sin,hypot,mix,ramp,oriented,spline,fade)
from whale_mesh import unit,cross

TORSO=[(29.85,5.51,4.88,.05),(31.82,5.71,4.95,.02),(33.3,6.01,5.1,.04),
       (35.21,6.57,5.47,.09),(36.84,6.94,5.41,.05),(37.92,6.18,4.84,0.),
       (38.72,4.73,3.9,0.),(39.26,3.09,2.98,0.)]


def blouse(piece):
    neck=piece('Neck','06 Body','Skin','neck')
    neck.loft([(37.26,2.81,2.74),(38.59,2.71,2.6),(39.41,2.71,2.6),(41.71,3.24,3.43)],SKIN)
    torso=piece('Blouse','07 White blouse','Cotton','spine')
    def fold(p,t,i):
        x,y,z=p
        crease=.11*(.5+.5*cos(t*8+y*.47))**3*fade((35.18-y)/3.)
        return x+crease*sin(t),y,z+crease*cos(t)
    torso.loft(spline(TORSO,3),lambda p,t,i:mix('#c9d8f4',WHITE,.84+.15*cos(t*5.)+.09*sin(i*.13)),52,fold)
    # Rounded collar folded forward on the white shirt. A small hollow at the throat.
    collar=piece('Collar','07 White blouse','Cotton','chest')
    for s,k in [(-1,'R'),(1,'L')]:
        collar.tube([(s*x,y,z,w,d) for x,y,z,w,d in [
            (.05,38.91,-3.13,.68,.27),(2.72,39.04,-1.88,.9,.36),
            (3.18,39.13,.64,.96,.39),(2.64,38.64,2.83,1.12,.43),(1.76,37.69,4.8,1.17,.42),
            (1.03,36.78,5.71,.41,.24),(.78,36.68,5.72,.09,.08)]],'#edf3ff',14,4,(0,1,0))
        part=piece('Suspender.'+k,'08 Pinafore','Twill','spine')
        rows=spline([(4.26,30.9,3.81),(4.29,32.76,3.91),(4.37,34.84,4.44),
            (4.33,36.62,4.5),(4.33,37.94,3.72),(4.39,38.74,2.13),
            (4.4,39.02,0.),(4.39,38.76,-2.16),(4.33,37.92,-3.72),
            (4.33,36.64,-4.41),(4.37,34.82,-4.37),(4.29,32.67,-3.91),(4.26,30.9,-3.81)],3)
        # Keep the full width across both shoulders. Tilt the outer edge into the torso.
        sections=[]
        for i,(x,y,z) in enumerate(rows):
            prev,nxt=rows[max(0,i-1)],rows[min(len(rows)-1,i+1)]
            a,b=nxt[1]-prev[1],nxt[2]-prev[2]
            d=hypot(a,b)
            section=[]
            for j in range(20):
                t=j*tau/20
                across=.793*sin(t)
                outer=.185*cos(t)-.63*across
                p=(s*(x+across),y-outer*b/d,z+outer*a/d)
                section.append((p,mix('#053976','#1467ae',.54+.32*cos(t))))
            sections.append(section)
        part.rings(sections,flip=s<0)


def skirt(piece):
    band=piece('Waistband','08 Pinafore','Twill','belt')
    band.loft([(29.42,6.92,6.28),(29.73,7.21,6.69),(30.67,6.89,6.19),
               (31.66,6.47,5.73),(31.77,6.28,5.59)],BLUE,60)
    hem=piece('Box pleats','08 Pinafore','Twill','skirt')
    loops=[]
    # Rolled hem connects the facing to the full dark inner layer.
    ts=[0,.012,.027,.037,.052,.071,.082,.094,.11,.17,.24,.35,.51,.69,.83,.94,1]
    n=16
    # Keep matching pleat rows across the facing so it cannot take a shortcut
    # through the outer cloth when the knees lift the front panels.
    for j in [*reversed(range(len(ts))),*range(len(ts))]:
        inside=len(loops)<len(ts)
        t=ts[j]
        ring=[]
        for i in range(10*n):
            a=tau*i/(10*n)
            crease=cos(n*a)-.245*cos(n*2*a)
            spread=(1-t)
            w=6.36+10.21*spread**1.142
            d=5.81+7.94*spread**1.12
            radius=1.+(.024+.033*spread)*crease*min(1.,spread*3.2)
            padding=.36 if inside else 0.
            y=18.65+t*12.12+spread*(.29*cos(a*3)+.163*sin(a*4)-.29*crease)
            c=mix('#003b76','#0964ac',.51+.32*crease+.12*sin(t*pi))
            if j in (3,4,5,6):c=mix('#155098','#4382be',.63+.27*crease)
            if j<=1:c='#123770'
            if inside:c='#0d3066'
            ring.append((((w*radius-padding)*sin(a),y,(d*radius-padding)*cos(a)),c))
        loops.append(ring)
    hem.rings(loops,caps=False)
    n=len(loops[0])
    end=len(hem.points)-n
    for i in range(n):
        a=(i-1)%n
        hem.faces.append((end+a,end+i,i,a))
    lining=piece('Lining','08 Pinafore','Twill','belt')
    lining.loft([(22.85,7.54,5.32),(23.43,7.88,5.75),(26.7,7.13,5.92),
                 (28.7,6.49,5.8),(30.27,6.26,5.51)],'#10306a',40)


def hand_at(s,u,v,h=0.):
    # u points along the palm, v towards the thumb.
    return (s*(WRIST[0]+.721*u+.68*v),WRIST[1]-.68*u+.721*v,WRIST[2]+.15*u+h)


def digit(s,i):
    if not i:
        points=[(1.07,1.27,.17,.641),(1.47,1.91,.32,.598),(2.06,2.63,.45,.546),
                (2.74,3.03,.58,.433),(2.95,3.06,.604,.089)]
    else:
        q=[.0,1.37,.44,-.51,-1.35][i]
        d=[0,2.55,2.97,2.62,1.99][i]
        w=[0,.505,.524,.504,.458][i]
        points=[(3.48+d*t,q*(.93+.335*t),.24*t*t,w*r) for t,r in
                [(0,1.03),(.28,.95),(.56,.902),(.84,.806),(.962,.561),(1.,.113)]]
    return [(*hand_at(s,u,v,h),r) for u,v,h,r in points]


def hand(piece,s,k):
    hand=piece('Palm.'+k,'06 Body','Skin','hand.'+k)
    axis=(.68*s,.721,0)
    hand.tube([(*hand_at(s,u,0,h),w,d) for u,w,d,h in [
        (-.72,1.29,1.03,.0),(.23,1.36,1.027,0.),(1.61,1.92,.949,.036),
        (2.63,2.04,.91,.046),(3.43,1.91,.79,.046),(3.87,1.61,.687,.065),
        (4.17,.66,.466,.07)]],SKIN,20,3,axis)
    for i,name in enumerate(('thumb','f_index','f_middle','f_ring','f_pinky')):
        finger=piece(name+'.'+k,'09 Fingers','Skin',name+'.'+k)
        finger.tube(digit(s,i),lambda p,t,u:mix(SKIN,'#ffbbae',u**3*.61),12,3,axis)


def sleeves(piece,s,k):
    upper=piece('Sleeve.'+k,'07 White blouse','Cotton','sleeve.'+k)
    upper.tube([(s*x,y,z,w,d) for x,y,z,w,d in [
        (4.23,37.38,.0,1.28,1.47),(5.36,37.17,0.,2.1,2.21),
        (6.82,36.44,0.,2.63,2.81),(8.69,34.94,-.13,2.75,2.76),
        (11.43,32.27,-.3,2.46,2.51),(12.11,31.72,-.35,2.56,2.67),
        (12.98,30.99,-.29,2.63,2.74),(14.06,29.95,-.06,2.48,2.54),
        (15.16,28.89,.147,2.69,2.83),(15.78,28.29,.23,2.57,2.62),
        (16.29,27.81,.33,2.23,2.29),(16.89,27.24,.44,2.01,2.04)]],
        lambda p,a,t:mix('#bfcff3',WHITE,.855+.131*cos(a*4+t*3.14)),24,4,(0,0,1))
    # Narrow diagonal gathers around the elbow and where the sleeve meets the cuff.
    rest=upper.points.copy()
    for i,(x,y,z) in enumerate(rest):
        u=i//24
        if not 9<=u<=37:continue
        a=tau*(i%24)/24
        ripple=.15*cos(u*1.32+.89*cos(a)+.65*sin(a*2))
        gather=(.81*fade(1-abs(u-21)/7)+fade(1-abs(u-34)/5))*ripple
        x0,y0,z0=rest[(i//24)*24+(i+12)%24]
        upper.points[i]=(x+(x-x0)*gather*.2,y+(y-y0)*gather*.2,z+(z-z0)*gather*.2)
    cuff=piece('Cuff.'+k,'07 White blouse','Cotton','cuff.'+k)
    cuff.tube([(*hand_at(s,u,0),r,r) for u,r in [(-2.13,1.92),(-1.89,2.36),(-1.77,2.37),
        (-1.57,2.291),(-.25,2.16),(.01,2.13),(.12,1.98)]],
        lambda p,a,t:mix('#d1e1fc',WHITE,.63+.21*cos(2*a)),24,3,(0,0,1))
    hand(piece,s,k)


def legs(piece,s,k):
    leg=piece('Leg.'+k,'06 Body','Skin','leg.'+k)
    leg.loft(spline([(4.55,1.88,2.04,0.,5.51*s),(7.37,2.02,2.14,-.086,5.26*s),
        (11.66,2.32,2.48,-.096,4.97*s),(13.04,2.34,2.43,.082,4.71*s),
        (14.49,2.31,2.41,.32,4.55*s),(16.76,2.54,2.65,.212,4.38*s),
        (21.68,2.99,3.1,.13,4.01*s),(25.68,3.21,3.27,0.,3.77*s),
        (27.17,2.85,2.93,0.,3.71*s)],3),lambda p,t,i:mix(SKIN,'#eba998',.2*fade((i-9)/4)),24)
    sock=piece('Sock.'+k,'10 Footwear','Cotton','shin.'+k)
    sock.loft([(y,r,r*1.07,-.07,s*(5.55-.074*(y-4.7))) for y,r in
        [(3.5,2.17),(4.56,2.18),(6.83,2.21),(7.93,2.37),(8.16,2.43),(8.76,2.45),
         (8.96,2.53),(9.34,2.53),(9.45,2.41)]],
        lambda p,t,i:mix('#c0d1ec',WHITE,.46 if i in (5,6) else .92),28)
    shoe=piece('Shoe.'+k,'10 Footwear','Leather','foot.'+k)
    for rows in [[(.0,2.71,4.55,1.86),(.16,2.95,4.9,1.89),(.45,3.05,5.01,1.88),
                  (.73,3.1,5.04,1.86),(.92,3.02,4.98,1.82)],
                 [(.81,3.01,4.97,1.82),(1.27,3.08,4.99,1.82),(2.29,2.99,4.71,1.78),
                  (2.87,2.82,4.39,1.56),(3.37,2.66,3.86,1.13),(4.3,2.52,3.06,.38),
                  (4.8,2.56,2.73,.04),(5.01,2.5,2.62,-.09)]]:
        sole=rows[0][0]==0
        shoe.loft([(y,w,d,z,s*5.56) for y,w,d,z in rows],
            lambda p,t,i:('#fbf4fa' if i else '#7c90b4') if sole else
            mix('#143673','#3874b4',.36+.48*cos(t)) if i<6 else '#2b568d',36)


def clothes(piece):
    blouse(piece)
    skirt(piece)
    for s,k in [(1,'L'),(-1,'R')]:
        sleeves(piece,s,k)
        legs(piece,s,k)
