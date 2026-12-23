"""Curved cheek, separate eye whites, iris, frames and rim highlights for the design sheets."""
from bisect import bisect_left
from math import atan2
from .pattern import (EYE,MILK,INK,WHITE,SKIN,tau,cos,sin,sqrt,exp,pi,mix,ramp,spline)

PROFILE=spline([(39.29,.84,1.11,2.35),(39.58,4.13,5.33,2.44),
    (40.58,8.53,8.84,2.01),(42.53,12.23,11.29,1.42),(45.88,15.64,13.39,.74),
    (50.37,17.33,14.77,.26),(55.63,17.88,15.12,-.07),(60.51,17.68,14.91,-.19),
    (65.36,16.19,13.86,-.53),(69.83,12.75,11.74,-.77),(73.31,6.17,6.28,-1.23),
    (73.99,1.45,1.38,-1.35)],4)
LEVEL=[r[0] for r in PROFILE]


def relief(x,y):
    # Rounded bridge, button nose, cheek pad, orbital recess and a shallow upper lip.
    # All are part of one face, with the separate eye surfaces following the same skin.
    ax=abs(x)
    nose=1.02*exp(-(x/1.09)**2-((y-48.2)/.9)**2)
    bridge=.59*exp(-(x/1.37)**2-((y-49.9)/2.55)**2)
    alar=.26*exp(-((ax-.94)/.62)**2-((y-47.92)/.55)**2)
    cheek_pad=.47*exp(-((ax-9.85)/4.18)**2-((y-46.32)/2.93)**2)
    socket=.32*exp(-((ax-7.21)/4.58)**2-((y-52.3)/3.57)**2)
    lip=.25*exp(-(x/2.27)**2-((y-44.49)/.98)**2)
    return nose+bridge+alar+cheek_pad+lip-socket


def cheek(x,y):
    j=max(1,min(len(LEVEL)-1,bisect_left(LEVEL,y)))
    a,b=PROFILE[j-1:j+1]
    t=(y-a[0])/(b[0]-a[0])
    w,d,z=[u+t*(v-u) for u,v in zip(a[1:],b[1:])]
    return z+d*sqrt(max(.01,1-(x/w)**2))+relief(x,y)


def head(piece):
    skin=piece('Face','01 Head','Skin')
    def tint(p,a,i):
        x,y,z=p
        light=mix('#ffd5cc',MILK,.52+.32*cos(a))
        warm=exp(-((abs(x)-11.)/3.02)**2-((y-47.04)/1.67)**2)
        warmth=.3*exp(-(x/1.5)**2-((y-47.84)/.67)**2)
        return mix(light,'#ff8d98',.59*warm+warmth if z>0 else 0)
    rings=[]
    for j,(y,w,d,mid) in enumerate(PROFILE):
        # Denser loops where they describe small changes of plane at the nose.
        steps=3 if 45.7<y<49.5 else 2 if 43.6<y<45.7 else 1
        for k in range(steps):
            v=k/steps
            h,r,depth,z0=[a+(b-a)*v for a,b in zip((y,w,d,mid),PROFILE[min(j+1,len(PROFILE)-1)])]
            row=[]
            for i in range(118):
                a=tau*i/118
                a-=.48*sin(a)
                x=r*sin(a)
                p=(x,h,z0+depth*cos(a)+(relief(x,h) if cos(a)>0 else 0.))
                row.append((p,tint(p,a,j)))
            rings.append(row)
    skin.rings(rings)
    for s,k in [(-1,'R'),(1,'L')]:
        part=piece('Ear.'+k,'01 Head','Skin')
        part.ball((s*16.95,48.98,-.11),(2.11,2.87,1.63),SKIN,24,13)
        part.ball((s*17.94,49.16,.52),(1.02,1.72,.92),'#ffb7b6',20,12)
        part.tube([(s*x,y,z,r) for x,y,z,r in [(17.52,50.27,1.27,.12),(18.11,50.45,1.21,.21),
                  (18.44,49.48,1.34,.22),(18.04,48.86,1.42,.18),(18.17,48.14,1.09,.06)]],
                  '#ffcec9',8,3)


def eyes(piece,mood):
    closed=mood in ('shut','happy')
    for s,k in [(-1,'R'),(1,'L')]:
        u=7.11
        if not closed:
            def iris(a,b,r):
                grad=ramp([(0,'#ffeafe'),(.17,'#ffbaff'),(.33,'#c283e8'),(.63,'#6054b6'),
                           (.91,'#302257'),(1,'#281c3b')],.5+.5*b)
                # Fine radial variation stays within the original violet iris.
                light=.049*(1+cos(31*atan2(b,a)+2.2*r))*min(1,r*2)
                return mix(mix(grad,'#ffeaff',light),'#372253',max(0.,(r-.87)*6.3))
            part=piece('Eyes.'+k,'02 Expression','Eyes')
            part.patch(s*u,EYE-.16,4.91,4.36,cheek,.105,.69,
                       lambda a,b,r:mix('#fffeff','#baaeda',.16+.16*r+.29*b))
            part.patch(s*(u-.11),EYE+.16,3.04,3.94,cheek,.695,.57,iris,sides=48,rings=18)
            part.patch(s*(u-.11),EYE+.64,1.53,2.35,cheek,1.236,.19,'#2a2048')
            shine=piece('Spark.'+k,'02 Expression','Glint')
            for x,y,w,h,col in [(-1.28,1.83,.92,1.,WHITE),(1.21,-1.85,.91,.94,'#fff2fa'),
                                 (-.45,-2.86,.48,.32,'#ffddfa'),(1.63,.96,.28,.29,'#f4f2ff')]:
                shine.patch(s*(u-.11)+x,EYE+y,w,h,cheek,1.446,.079,col,sides=22,rings=4)
        lash=piece('Lashes.'+k,'02 Expression','Ink')
        if not closed:
            arch=[(2.42,.24,.087),(3.02,2.57,.26),(4.85,4.11,.437),(7.66,4.57,.493),
                  (10.37,3.71,.582),(11.76,1.91,.56),(12.18,.11,.32),(12.07,-.98,.044)]
            z=.82
            for j in range(2):
                lash.tube([(s*x,EYE+y,cheek(x,EYE+y)+.78,w) for x,y,w in [
                    (11.34+j*.36,2.04-j*.52,.37),(12.33+j*.27,2.41-j*.58,.26),
                    (12.96+j*.2,3.03-j*.62,.029)]],'#3b2640',8,3)
        else:
            sign=1 if mood=='happy' else -1
            arch=[(x,y*sign,w) for x,y,w in [(2.75,-.88,.055),(4.43,.44,.243),
                  (7.32,.95,.458),(9.99,.37,.414),(12.18,-.91,.04)]]
            z=.13
        lash.tube([(s*x,EYE+y,cheek(x,EYE+y)+z,w) for x,y,w in arch],'#37223a',10,4)
        brow=piece('Brow.'+k,'02 Expression','Ink')
        brow.tube([(s*x,y,cheek(x,y)+.165,r) for x,y,r in
                   [(3.9,59.21,.043),(6.69,60.22,.211),(9.31,60.41,.163),(11.73,59.77,.031)]],
                  '#6082ad',8,4)
    mouth=piece('Mouth','02 Expression','Lip')
    if mood in ('open','happy'):
        radius=3.61 if mood=='open' else 2.31
        y0=44.36 if mood=='open' else 44.61
        mouth.patch(0,y0,3.24 if mood=='open' else 3.55,radius,cheek,.156,.05,
            lambda a,b,r:mix(mix('#ff8a9c','#ad405f',.52+.57*b),'#a4485a',max(0.,(r-.81)*5)))
        mouth.patch(.03,y0-radius*.27,2.47,radius*.545,cheek,.23,.03,'#ff919f')
    else:
        mouth.tube([(x,y,cheek(x,y)+.119,w) for x,y,w in
                    [(-1.98,44.85,.034),(-1.32,44.34,.16),(0,44.094,.168),
                     (1.28,44.36,.16),(1.98,44.91,.034)]],'#914258',9,4)


def frames(piece):
    rim=piece('Glasses','03 Spectacles','Frame')
    def lens(x,y=51.48):
        return 16.91-.018*x*x-.245*max(0.,51.48-y)
    for s,k in [(-1,'R'),(1,'L')]:
        loop=[]
        for j in range(76):
            a=tau*j/76
            x=s*7.07+5.92*cos(a)
            y=51.48+5.94*sin(a)
            loop.append((x,y,lens(x,y)))
        rim.circle(loop,.228,lambda t:mix('#8799bf','#37406b',.6+.49*sin(t*tau)),12)
        temple=piece('Temple.'+k,'03 Spectacles','Frame')
        temple.tube([(s*x,y,z,r) for x,y,z,r in [(12.85,52.66,13.94,.266),(13.71,52.71,13.91,.335),
                    (15.65,52.75,10.23,.186),(17.71,52.53,2.67,.175),(18.17,51.64,.015,.209),
                    (18.27,50.33,-.77,.147)]],'#435987',10,4)
    rim.tube([(x,y,lens(x),r) for x,y,r in [(-1.21,51.86,.208),(-.74,52.31,.229),
              (0,52.49,.234),(.74,52.31,.229),(1.21,51.86,.208)]],'#465276',10,4)
