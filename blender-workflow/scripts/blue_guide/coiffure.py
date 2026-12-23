"""The reference's domed whale hat, its off-centre flukes, the fringe and trailing hair."""
from .pattern import (tau,pi,sqrt,exp,cos,sin,mix,ramp,WHITE,INK,spline,fade)
from .portrait import cheek


def water(t):
    return ramp([(0,'#02549b'),(.19,'#096ac6'),(.57,'#2b87ea'),(.93,'#489cf2'),(1,'#60adfa')],t)


def cap(piece):
    base=piece('Crown','04 Whale','Marine')
    # The crown is hollow. Keep the seam rolled, with the front lifted above the fringe.
    def surface(x,y):
        # Solve the lifted front of the brim as well as the dome at this meridian.
        t0,t1=0.,1.
        for _ in range(15):
            t=(t0+t1)*.5
            theta=(1-t)*(pi/2-.015)+.01
            a=sin(theta)
            z=sqrt(max(.00001,a*a-(x/21.07)**2))
            if 66.19+18.93*cos(theta)+3.71*(z/a)**2.2*(1-t)**4 < y:
                t0=t
            else:t1=t
        return 18.43*z-.94
    rows=[]
    for j in range(27):
        t=j/26
        a=.019+t*(pi/2-.064)
        rows.append((21.07*sin(a)-.78*sin(a),18.93*cos(a)-.74,18.43*sin(a)-.68*sin(a),1-t,.059))
    rows.extend([(20.63,-.28,18.06,0,.02),(20.91,-.17,18.31,0,.03)])
    for i in range(37):
        a=(1-i/36)*(pi/2-.015)+.01
        rows.append((21.07*sin(a),18.93*cos(a),18.43*sin(a),i/36,.13+i/44))
    layers=[]
    for width,h,depth,t,v in rows:
        layer=[]
        for i in range(96):
            a=i*tau/96
            rise=3.71*max(0,cos(a))**2.2*(1-t)**4
            y=66.19+h+rise
            c=mix(water(v),'#99d4ff',.15*max(0,cos(a+.65))**4*t)
            if v<.153:c='#07437f'
            layer.append(((sin(a)*width,y,cos(a)*depth-.94),c))
        layers.append(layer)
    base.rings(layers)
    mark=piece('Whale smile','04 Whale','Embroidery')
    for s,k in [(-1,'R'),(1,'L')]:
        # Bulging pink cheeks and black smiling eyes are sewn directly into the blue cap.
        mark.patch(s*12.56,73.95,3.37,1.71,surface,.125,.125,'#ffafd2',tilt=s*-.16)
        mark.tube([(s*x,y,surface(x,y)+.174,w,.318*w) for x,y,w in [
            (6.29,77.09,.04),(7.68,77.84,.418),(9.78,78.18,.596),
            (11.81,77.92,.476),(13.72,77.22,.056)]],'#101530',12,5,(0,1,0))
        mark.patch(s*8.52,77.98,.28,.19,surface,.395,.03,WHITE,sides=14,rings=3)
        fin=piece('Fin.'+k,'04 Whale','Marine')
        fin.tube([(s*x,y,z,d,w) for x,y,z,d,w in [
            (19.24,66.73,1.03,1.66,.55),(21.32,66.14,1.12,3.55,1.02),
            (23.97,65.33,1.32,3.41,1.15),(26.68,65.34,1.62,2.27,.67),
            (29.19,65.96,1.66,.106,.088)]],lambda p,a,t:water(.41+.12*cos(a)+.22*t),20,6,(0,0,1))
    mark.tube([(x,y,surface(x,y)+.144,w) for x,y,w in [
        (-1.81,75.16,.096),(-.88,74.76,.194),(0,75.17,.193),(.88,74.76,.194),(1.81,75.16,.096)]],
        '#ffb2d5',9,5)
    stalk=piece('Tail peduncle','04 Whale','Marine')
    stalk.tube([(14.8,69.42,-8.87,3.64,3.4),(18.22,72.05,-10.34,3.15,2.71),
                (21.51,76.76,-11.86,2.13,1.93),(23.34,81.95,-12.12,1.27,1.14),
                (23.59,85.21,-11.88,.73,.66)],lambda p,a,t:water(.27+.28*t+.11*sin(a)),22,6)
    for s,k in [(-1,'R'),(1,'L')]:
        fluke=piece('Fluke.'+k,'04 Whale','Marine')
        fluke.tube([(23.51+s*x,y-(2.11*t if s==1 else 0),z-t*s*3.92,w,d) for t,(x,y,z,w,d) in enumerate_01([
            (-.33,84.45,-11.91,.44,.53),(1.55,85.64,-11.99,1.79,1.17),
            (3.32,87.14,-11.99,2.26,1.48),(5.41,88.93,-11.57,1.89,1.21),
            (7.81,90.41,-10.98,.72,.57),(8.99,91.33,-10.47,.079,.06)])],
            lambda p,a,t:mix('#135ebc','#65caff',.38+.23*t+.29*cos(a)),20,5,(0,1,0))


def enumerate_01(rows):
    return [(i/(len(rows)-1),row) for i,row in enumerate(rows)]


def strand(obj,path,light=0,sides=14,steps=5,axis=(1,0,0)):
    def tone(pt,a,t):
        h=pt[1]
        tint=ramp([(11,'#7cbdf1'),(25,'#b8e4ff'),(36,'#98d4ff'),(47,'#7cbffa'),
                   (54,'#9ad4fe'),(62,'#aedbff'),(66,'#d8efff'),(72,'#76b7f7')],h)
        band=exp(-((h-64.3+1.09*sin(a))*.79)**2)
        x=cos(a+.52)
        return mix(mix(tint,'#346bc5',.19*(1-x)-light),WHITE,
                   band*.33+.116*max(0,x)**7+.037*(.5+.5*cos(6*a+.5*t)))
    first=len(obj.points)
    obj.tube(path,tone,sides,steps,axis)
    start,n,m,caps=obj.charts[-1]
    for j in range(m):
        row=obj.points[first+j*n:first+(j+1)*n]
        mid=tuple(sum(v[k] for v in row)/n for k in range(3))
        for i,pt in enumerate(row):
            u=tau*i/n
            line=u*5+.62*sin(j*.17)+.41*sin(u)
            r=1.+(.038*cos(line)+.017*cos(2*line))*(.58+.42*sin(pi*j/(m-1)))
            obj.points[start+j*n+i]=tuple(a+(b-a)*r for a,b in zip(mid,pt))


def hair(piece):
    cap=piece('Crown hair','05 Hair','Silk')
    cap.loft(spline([(52.16,15.33,12.86,-3.01),(56.6,18.79,14.56,-2.77),
                     (61.92,19.64,16.84,-1.85),(66.93,18.78,16.3,-1.09),
                     (70.,16.1,13.08,-1.32),(73.61,7.31,7.12,-1.67),
                     (74.19,1.33,1.33,-1.85)],3),'#b9dfff',64)
    fringe=piece('Bangs','05 Hair','Silk')
    strand(fringe,[(-2.15,71.39,12.77,4.02,1.23),(-2.75,68.89,14.38,6.13,2.04),
        (-2.01,64.68,15.56,6.08,2.44),(-.33,61.29,16.02,4.62,1.76),
        (1.53,59.62,15.87,1.94,1.06),(4.21,58.47,15.25,.082,.086)],.12,26)
    strand(fringe,[(-7.58,69.82,12.71,1.44,1.),(-6.61,66.01,15.04,1.55,1.73),
        (-4.27,62.64,15.89,1.61,1.67),(-1.72,60.54,16.21,.99,.93),
        (.42,59.12,16.56,.053,.06)],.139,16)
    for s,k in [(-1,'R'),(1,'L')]:
        fringe=piece('Fringe.'+k,'05 Hair','Silk')
        # The two small inner locks hide the scalp cap between the big clumps.
        strand(fringe,[(s*x,y,z,w,d) for x,y,z,w,d in [
            (5.11,69.84,13.52,2.08,.86),(5.73,65.29,14.17,2.66,1.42),
            (5.87,62.74,14.97,1.91,1.15),(6.71,61.31,14.61,1.17,.71),
            (8.84,60.28,13.02,.046,.046)]],.109,16)
        a=[(4.88,69.91,13.48,3.41,1.41),(8.24,66.08,13.31,4.32,2.54),
           (12.42,62.09,11.87,3.36,2.13),(16.23,58.48,9.9,2.58,1.5),
           (20.14,56.31,7.44,1.35,.87),(23.14,57.09,5.7,.078,.068)]
        if s<0:
            a=[(9.94,69.03,11.45,3.58,1.6),(12.02,65.1,11.23,4.67,2.88),
                (14.43,61.01,10.63,3.78,2.24),(16.95,57.86,8.9,2.68,1.81),
                (20.67,56.82,6.18,1.72,.93),(23.53,57.06,5.7,.08,.068)]
        strand(fringe,[(s*x,y,z,w,d) for x,y,z,w,d in a],.07,22,5,(0,1,0))
        strand(fringe,[(s*x,y,z,w,d) for x,y,z,w,d in [
            (14.81,67.64,8.93,2.31,1.86),(17.16,62.18,7.26,3.31,2.29),
            (18.12,55.16,5.62,2.87,2.84),(17.83,48.82,5.71,2.41,2.4),
            (15.88,43.71,6.04,1.59,1.67),(12.64,40.73,7.33,.063,.068)]],.04,19)
        strand(fringe,[(s*x,y,z,w,d) for x,y,z,w,d in [
            (16.12,61.84,6.64,2.71,1.67),(17.55,55.71,7.63,2.19,1.72),
            (16.85,50.81,8.1,1.57,1.49),(15.17,46.5,9.37,.83,.93),
            (12.51,43.23,9.04,.042,.042)]],.12)
        plume=piece('Flyaways.'+k,'05 Hair','Silk')
        for j in range(3):
            strand(plume,[(s*x,y,z,w,d) for x,y,z,w,d in [
                (16.56,54.5-j*2,-2.,1.68,.92),(19.32,49.8-j*2,-2.8,1.38,.82),
                (24.79+j*1.23,45.95-j*1.63,-3.26-j*2.,1.39-.21*j,.77),
                (28.11+j*1.02,42.17-j*2.,-4.93-j*2.,1.18-.23*j,.81),
                (29.64+j*.97,37.18-j*1.63,-5.84-j*1.9,.88,.51),
                (29.13+j*1.08,32.41-j*1.71,-7.32-j*1.7,.57,.31),
                (26.81+j*1.24,28.67-j*1.81,-9.87-j*1.4,.04,.035)]],.128,11)
    back=piece('Mantle','05 Hair','Silk')
    for j in range(-6,7):
        a=j*.238
        u=sin(a)
        v=cos(a)
        ripple=sin(2.63*j+.59)
        pick=cos(4.33*j-.28)
        x=16.68*u
        z=-3.22-12.7*v
        tip=20.85+2.24*pick+.92*ripple
        knots=[(x*.84,69.28,z*.84,3.69,2.93),(x,62.41,z,4.31,3.79),
               (x*1.02,53.73,z-.51,4.23,4.31),(x*1.04,46.34,z-.71,4.37,3.6),
               (x*1.25+.82*ripple,39.47,z-1.94,4.73,3.41),(x*1.42+1.48*ripple,33.45,z-2.95,4.31,3.13),
               (x*1.47+1.69*ripple,tip*.62+13.86,z-2.54,3.51,2.58),
               (x*1.41+1.54*ripple,tip+3.02,z-2.32+.63*ripple,2.03+.16*pick,1.63),
               (x*1.32+2.41*ripple,tip,z-3.21+1.49*ripple,.058,.073)]
        rings=[]
        for px,py,pz,rx,rz in reversed(spline(knots,4)):
            ring=[]
            for l in range(17):
                t=tau*l/17
                wave=1+.043*cos(t*5+.17*py+pick)+.018*sin(4*t+.27*py+j)
                dx=wave*rx*sin(t)
                dz=wave*rz*cos(t)
                pt=(px+v*dx-u*dz,py,pz+u*dx+v*dz)
                color=ramp([(14,'#7cbdf1'),(25,'#b8e4ff'),(36,'#98d4ff'),(47,'#7cbffa'),
                            (58,'#9ad4fe'),(67,'#c2e5ff')],py)
                tone=mix(color,'#4586d0',.17*(1+cos(2*t))+.039*ripple)
                ring.append((pt,mix(tone,WHITE,.123*max(0,-cos(t+.32))**10)))
            rings.append(ring)
        back.rings(rings)
    for s,k in [(-1,'R'),(1,'L')]:
        # A long curling edge finishes the silhouette behind the outstretched hand.
        curl=piece('Ribbons of hair.'+k,'05 Hair','Silk')
        strand(curl,[(s*x,y,z,w,d) for x,y,z,w,d in [
            (16.31,49.12,-6.85,2.27,1.03),(19.49,44.4,-5.35,2.46,1.34),
            (23.91,40.61,-5.21,2.64,1.86),(27.,35.06,-6.54,2.62,1.34),
            (28.,29.78,-7.68,2.27,1.06),(26.84,24.87,-8.76,1.61,.94),
            (26.02,21.75,-9.8,.83,.49),(26.98,19.5,-11.11,.082,.053)]],.159,18)
