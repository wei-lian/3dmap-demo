"""Whale cap, deliberately sculpted hair and the expression of the company mascot."""
from math import sin, cos, tau, pi, sqrt
from whale_mesh import mix, ramp

SKIN = '#ffddcf'
HAIR = [(0, '#648cda'), (.29, '#8ebff5'), (.52, '#bbdeff'), (.72, '#96ccfa'), (1, '#6195db')]
INK = '#33203e'
BLUE = '#2067bb'
WHITE = '#fff9ff'
# The jaw narrows lower than a sphere. The eye patches use exactly the same profile.
JAW = [(.785,.021,.033,.055),(.791,.078,.104,.054),(.809,.138,.152,.049),
       (.835,.197,.198,.042),(.87,.246,.234,.038),(.918,.293,.261,.028),
       (.97,.323,.285,.019),(1.025,.334,.298,.013),(1.09,.339,.301,.008),
       (1.16,.336,.298,.006),(1.223,.32,.287,.002),(1.286,.283,.259,0),
       (1.333,.232,.208,0),(1.38,.137,.127,0),(1.4,.025,.022,0)]


def front(rows, x, y):
    for low, high in zip(rows, rows[1:]):
        if low[0] <= y <= high[0]:
            t = (y-low[0])/(high[0]-low[0])
            w,d,z = (a+(b-a)*t for a,b in zip(low[1:], high[1:]))
            return z + d*sqrt(max(.0001,1-(x/w)**2))
    raise ValueError(f'Point beyond sculpted profile: {x,y}')


def face_z(x, y):
    return front(JAW,x,y)


def head(m, eyes, lashes):
    m.loft(JAW,lambda p,a,i:mix('#ffcebd','#ffe3d4',min(1,.76*cos(a)+.26)),64)
    for s in (-1,1):
        m.ball((s*.334,1.012,.006),(.07,.082,.048),SKIN,20)
        m.ball((s*.357,1.01,.044),(.032,.047,.011),'#f5a596')
        m.ball((s*.353,.966,.046),(.013,.013,.014),'#ffdb91',12,6)
        m.inset(s*.207,.957,.066,.034,face_z,.0025,.0006,
                lambda x,y,r:mix('#ff9896','#ffdfce',r**1.32),24,6,.08*s)
        for n in (-1,0,1):
            m.inset(s*.205+n*.016,.954,.0035,.008,face_z,.0038,.0003,'#ffa5a8',10,1,-.3)
        # A soft brow visible in the gap between the frames and fringe.
        brow=[(.077,1.163),(.115,1.177),(.16,1.181),(.195,1.171),(.221,1.155)]
        m.tube([(s*x,y,face_z(x,y)+.005,r) for (x,y),r in zip(brow,[.002,.006,.006,.004,.001])],'#805e78')
        iris(eyes,s)
        # Closed lids are modelled separately so that blinking never compresses a face.
        lashes.tube([(s*x,y,face_z(x,y)+.013,r) for x,y,r in [
            (.075,1.038,.003),(.112,1.051,.006),(.161,1.054,.008),(.2,1.047,.007),(.23,1.035,.002)
        ]],INK)
    m.ball((0,.978,.308),(.012,.008,.007),'#ffd0bf',12,6)
    m.tube([(x,y,face_z(x,y)+.005,r) for x,y,r in [
        (-.047,.916,.0035),(-.029,.905,.005),(.001,.9,.0055),(.031,.905,.005),(.046,.918,.003)
    ]],'#703948',8,4)
    m.inset(-.002,.887,.016,.003,face_z,.003,.0008,'#fff2e3',12,2)


def iris(m,s):
    x,y=s*.146,1.044
    def sclera(a,b,r):
        return mix('#fffaf9','#b1adc7',max(0,b*.87+.13*r))
    m.inset(x,y,.085,.078,face_z,.004,.006,sclera,32,6,s*.085)
    m.inset(x-s*.003,y+.002,.067,.077,face_z,.0095,.005,'#392245',34,5)
    stops = [(0,'#211938'),(.3,'#40225d'),(.55,'#7644a9'),(.81,'#c38af7'),(1,'#fecbff')]
    def gradient(a,b,r):
        return mix(ramp(stops,(1-b)/2),'#341c54',.34*r**6)
    u=x-s*.003
    m.inset(u,y+.002,.061,.072,face_z,.011,.006,gradient,36,9)
    m.inset(u,1.058,.038,.054,face_z,.015,.006,
            lambda a,b,r:mix('#251a36','#4c266c',max(-b,0)),26,5)
    # Multi-level reflections, lower limbal arc, iris flecks.
    for dx,dy,w,h,c in [(-.024,.033,.018,.02,WHITE),(.034,-.023,.0085,.009,'#fffafc'),
                         (.022,.042,.005,.005,WHITE),(-.014,-.052,.011,.005,'#ffe7ce')]:
        m.inset(u+dx,y+dy,w,h,face_z,.022,.002,c,16,2)
    for i in range(6):
        a=pi*(1.15+.69*i/5)
        m.inset(u+.048*cos(a),y+.055*sin(a),.0019,.004,face_z,.018,.001,'#efc5ff',8,1,a-1.57)
    arc=[(.063,1.045,.002),(.071,1.08,.007),(.102,1.11,.012),(.152,1.122,.013),
         (.199,1.112,.014),(.218,1.092,.012),(.227,1.051,.006),(.22,1.02,.001)]
    m.tube([(s*x,y,face_z(x,y)+.014,r) for x,y,r in arc],INK,9)
    for i in range(2):
        x,y=.20+i*.014,1.107-i*.017
        m.tube([(s*a,b,face_z(a,b)+.016,r) for a,b,r in
                ((x-.013,y-.004,.008),(x+.012,y,.009),(x+.029,y+.014,.001))],INK,7)
    m.tube([(s*x,y,face_z(x,y)+.007,r) for x,y,r in
            ((.174,.969,.001),(.199,.984,.0025),(.216,1.007,.001))],'#934b76',6)


def glasses(m):
    # Slightly wrapped temple rims with a brass hinge and a double-curved bridge.
    def lens(x, y):
        return .369-.15*abs(x)-.30*x*x-.11*(y-1.04)**2
    for s in (-1,1):
        def rim(a):
            x,y=s*(.146+.126*cos(a)),1.036+.12*sin(a)
            return (x,y,lens(x,y))
        path=[rim(i*tau/56) for i in range(57)]
        m.stroke(path,.0056,'#29335c',8,1)
        m.stroke([rim(pi*(1.12+i*.035)) for i in range(10)],.0058,'#807190',7,1)
        m.ball((s*.272,1.05,lens(.272,1.05)),(.014,.012,.012),'#f7bc6e',12,7)
        m.stroke([(s*.271,1.05,lens(.271,1.05)),(s*.302,1.066,.248),(s*.334,1.07,.117),
                  (s*.349,1.065,.02),(s*.344,1.027,-.016)],.006,'#28324f',7)
        for x,y,w,h in [(.215,1.115,.014,.0026),(.23,1.099,.008,.002)]:
            m.inset(s*x,y,w,h,lens,.002,.0005,'#f8fcff',12,1,-.75*s)
    m.stroke([(-.022,1.046,.365),(-.013,1.054,.367),(0,1.057,.368),
              (.013,1.054,.367),(.022,1.046,.365)],.0057,'#394060',8)


def lock(m,points,shift=0,shade=0,sides=14):
    def tint(p,a,t):
        c=ramp(HAIR,t)
        dark=shade+.076*cos(3*a+shift)+.035*sin(a*6+t)
        c=mix(c,'#487bbe',max(0,dark))
        return mix(c,'#ebfbff',max(0,cos(a*3+shift))**11*.5*(1-abs(t-.4)))
    m.tube(points,tint,sides,4)


def hair(m, back):
    # Crown, two side locks and a swept fringe, kept clear of the eyes and frames.
    m.ball((0,1.202,-.066),(.375,.289,.337),'#81bef2',40,17)
    for side in (-1,1):
        def mirror(rows):
            return [(x*side,y,z,w,d) for x,y,z,w,d in rows]
        lock(m,mirror([(.207,1.338,.113,.082,.054),(.279,1.236,.157,.087,.074),
                       (.295,1.116,.174,.068,.065),(.298,1.007,.171,.051,.059),
                       (.283,.898,.212,.029,.035),(.235,.812,.224,.001,.001)]),side+.5)
        lock(m,mirror([(.246,1.34,.082,.061,.045),(.323,1.242,.076,.058,.072),
                       (.348,1.182,.063,.044,.041),(.395,1.144,.082,.022,.02),
                       (.432,1.15,.105,.001,.001)]),1)
        lock(m,mirror([(.149,1.377,.154,.064,.033),(.215,1.321,.205,.077,.055),
                       (.246,1.241,.224,.059,.053),(.262,1.163,.231,.041,.036),
                       (.279,1.104,.229,.001,.001)]),2)
    for i,rows in enumerate([
        [(-.151,1.39,.158,.067,.054),(-.175,1.32,.239,.092,.069),(-.201,1.235,.272,.064,.054),
         (-.248,1.17,.227,.031,.026),(-.253,1.124,.216,.001,.001)],
        [(-.086,1.406,.203,.054,.042),(-.108,1.324,.269,.085,.085),(-.124,1.259,.305,.064,.065),
         (-.135,1.205,.311,.033,.038),(-.163,1.175,.306,.001,.001)],
        [(.084,1.397,.202,.068,.032),(.103,1.323,.269,.102,.076),(.133,1.258,.293,.081,.063),
         (.165,1.209,.285,.048,.052),(.222,1.169,.251,.001,.001)],
        [(.058,1.415,.201,.055,.041),(.056,1.331,.278,.070,.086),(.086,1.236,.318,.059,.055),
         (.101,1.174,.311,.029,.029),(.131,1.152,.317,.001,.001)],
        [(-.025,1.413,.206,.057,.037),(-.047,1.336,.289,.092,.088),(-.05,1.255,.325,.078,.065),
         (-.017,1.188,.327,.06,.041),(.035,1.151,.322,.033,.021),(.068,1.153,.325,.001,.001)]
    ]):
        lock(m,rows,i+.3, .014)
    # Tuck the tips of the high curls behind the rolled brim on both temples.
    for i,(x,y,z) in enumerate(m.points):
        h=y+m.pivot[1]
        blend=max(0.,min(1.,(h-1.236)/.048))
        if blend and z>0:
            m.points[i]=(x,y,z*(1-.05*blend))
    # The long layers sweep behind the shoulders and curl away from the skirt.
    for j in range(-6,7):
        a=j*.232
        s=sin(a)
        c=cos(a)
        bend=sin(j*1.73)
        end=.415+.062*bend+.072*abs(s)
        def loc(radius,y,sway,w,d):
            return (radius*s+sway,y,-radius*c-.052-.125*(1-y),w,d)
        lock(back, [loc(.215,1.337,0,.092,.067),loc(.315,1.12,0,.104,.069),
              loc(.301,.94,.014*bend,.094,.075),loc(.326,.771,.03*bend,.09,.068),
              loc(.391,.641,.019*bend,.069,.051),loc(.417,end+.065,.009*bend,.039,.031),
              loc(.386,end,.022*bend,.001,.001)],j*.72,.068+abs(j)*.01,12)
    for s in (-1,1):
        lock(back,[(s*.262,1.037,-.117,.042,.05),(s*.348,.827,-.102,.045,.051),
                   (s*.432,.73,-.17,.043,.03),(s*.456,.637,-.196,.024,.024),
                   (s*.452,.594,-.18,.001,.001)],1.5,.05,10)


CAP = [(1.226,.372,.349,-.008),(1.236,.397,.398,-.01),
       (1.252,.412,.411,-.01),(1.283,.409,.408,-.01),
       (1.337,.4,.389,-.013),(1.395,.377,.362,-.017),
       (1.45,.337,.323,-.022),(1.496,.28,.27,-.029),
       (1.53,.202,.212,-.034),(1.554,.11,.13,-.04),(1.563,.028,.039,-.046)]


def hat(m,tail):
    # The brim dips at both temples, leaving the swept bangs visible in the middle.
    def curve(a,i):
        return max(0,cos(a))**2*.071*max(0,1-i/8)
    def paint(p,a,i):
        gradient = [(0,'#144987'),(.11,'#1161b7'),(.44,'#288aea'),(.9,'#3695ed'),(1,'#56adfa')]
        return ramp(gradient,i/10)
    m.loft(CAP,paint,60,lambda p,a,i:(p[0],p[1]+curve(a,i),p[2]))
    def surface(x,y):
        v=y
        for _ in range(4):
            for i,(lo,hi) in enumerate(zip(CAP,CAP[1:])):
                if lo[0]<=v<=hi[0]:
                    k=(v-lo[0])/(hi[0]-lo[0])
                    r=lo[1]+k*(hi[1]-lo[1])
                    v=y-.071*max(0,1-(x/r)**2)*max(0,1-(i+k)/8)
                    break
        return front(CAP,x,v)
    seam=[]
    for i in range(81):
        a=tau*i/80
        seam.append((.412*sin(a),1.254+curve(a,2),.411*cos(a)-.01))
    m.stroke(seam,.0058,'#104590',7,1)
    for s in (-1,1):
        # Plump flippers with a pale blue underside and a pointed tip.
        m.tube([(s*x,y,z,w,d) for x,y,z,w,d in [
            (.35,1.272,-.007,.032,.065),(.399,1.247,-.012,.045,.097),
            (.452,1.214,-.008,.033,.085),(.5,1.203,.014,.018,.056),
            (.532,1.212,.038,.002,.002)]],
            lambda p,a,t:mix('#236fcf','#71b7ff',max(0,-sin(a))),14,4,(0,1,0))
        # Whale cheeks are raised embroidered ovals, not a print of the reference image.
        m.inset(s*.231,1.362,.052,.027,surface,.003,.007,'#ff95b4',28,5,-s*.1)
        for offset in (-.015,.004,.023):
            m.inset(s*.231+offset,1.361,.003,.011,surface,.012,.001,'#f26094',10,2,-.43)
        pts=[(.106,1.438,.004),(.134,1.452,.01),(.17,1.457,.012),(.201,1.449,.011),(.221,1.434,.003)]
        m.tube([(s*x,y,surface(x,y)+.005,r) for x,y,r in pts],'#101f42',9)
        m.inset(s*.177,1.457,.006,.004,surface,.017,.002,WHITE,10,2)
    smile=[(-.052,1.413),(-.045,1.396),(-.024,1.392),(0,1.402),
           (.024,1.392),(.045,1.396),(.052,1.413)]
    m.stroke([(x,y,surface(x,y)+.004) for x,y in smile],.0045,'#9de7fc',8)
    # A forked fluke curls up from the back seam and is free to sway on its own pivot.
    tail.tube([(.13,1.36,-.258,.085),(.243,1.423,-.267,.066),(.321,1.497,-.241,.041),
               (.335,1.575,-.209,.027),(.346,1.629,-.186,.016)],
              lambda p,a,t:mix('#1959a8','#277ed8',t),16,4)
    for s in (-1,1):
        tail.tube([(.338,1.611,-.197,.016,.018),(.342+s*.04,1.637,-.181,.042,.032),
                   (.347+s*.096,1.665,-.17+s*.018,.039,.033),
                   (.355+s*.147,1.681,-.152+s*.021,.018,.012),
                   (.351+s*.17,1.699,-.141+s*.019,.001,.001)],
                  lambda p,a,t:mix('#1464c4','#50abf9',t),12,4,(0,1,0))
    # An asymmetric little trio of water drops on the rear panel.
    for x,y,r in [(-.164,1.4,.026),(-.11,1.38,.019),(-.074,1.401,.012)]:
        pos=-front([(u,v,w,-t) for u,v,w,t in CAP],x,y)
        m.ball((x,y,pos),(r,r,.012),'#90cbff',12,6)
