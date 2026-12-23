"""Brand family. Separate body patterns and accessories share the cap and facial landmarks."""
from math import sin,cos,pi,tau
from whale_mesh import Part,mix
from whale_head import SKIN,WHITE,hair,head,hat,glasses,face_z,lock
from whale_body import child_character,scarf
from whale_proportions import SIZES

INK='#183669'
SEA='#12529f'
POOL='#3aace6'
GOLD='#ffc13d'
LINEN='#f3f6ff'


def remap(part,fn):
    """Re-anchor a pattern together with its hinge, before anything is posed."""
    old=part.pivot
    new=fn(*old)
    def mapped(p):
        q=fn(*(u+v for u,v in zip(old,p)))
        return tuple(a-b for a,b in zip(q,new))
    part.points=list(map(mapped,part.points))
    part.pivot=new
    return part


def face(parts,size,adult):
    def joint(name,parent,pivot,role='Base'):
        parts[name]=Part(name,parent,pivot,'',role)
        return parts[name]
    neck=(0,.82,0)
    eyes=(0,1.045,.28)
    head(joint('Head','Body',neck),joint('Eyes','Head',eyes,'Iris'),joint('Blink','Head',eyes))
    glasses(joint('Glasses','Head',neck))
    hair(joint('Fringe','Head',neck),joint('Hair','Head',(0,1.189,-.12)))
    hat(joint('Whale','Head',neck,'Marine'),joint('Tail','Whale',(.16,1.359,-.238),'Marine'))
    # Resize the irises and the lids in face coordinates. Reproject onto the curved cheek.
    def eyes_fn(x,y,z):
        s=-1 if x<0 else 1
        u=s*.146+(x-s*.146)*(.81 if adult else .92)
        v=1.046+(y-1.046)*(.70 if adult else .88)
        return u,v,z+face_z(u,v)-face_z(x,y)
    for key in ('Eyes','Blink'):
        node=parts[key]
        node.points=[(u,v-eyes[1],w-eyes[2]) for u,v,w in
                     (eyes_fn(x,y+eyes[1],z+eyes[2]) for x,y,z in node.points)]
    # The older guide has shorter face-framing strands, a tapered jaw and a low side ponytail.
    # On the student the flowing back hair is gathered in two sections behind the collar.
    if adult:
        back=parts['Hair']=Part('Hair','Head',(0,.972,-.265))
        for j in range(-5,6):
            a=j*.293
            x=.31*sin(a)
            z=-.31*cos(a)-.061
            lock(back,[(x*.71,1.338,z*.72,.096,.084),(x,1.129,z,.104,.08),
                       (x*.96,.992,z-.032,.09,.076),(x*.75+.053,.881,z-.081,.084,.066),
                       (x*.48+.102,.826,z-.112,.061,.045),(.12+x*.15,.842,z-.14,.006,.006)],j*.59,.04,12)
        for j in range(-4,5):
            d=j/4
            lock(back,[(.13+d*.06,.919,-.324,.063,.051),(.176+d*.082,.811,-.392,.07,.075),
                       (.234+d*.107,.68,-.443+.068*d*d,.072,.073),
                       (.287+d*.099,.496,-.461+.079*d*d,.064,.058),
                       (.281+d*.084,.315+.071*d*d,-.466+.123*d*d,.041,.035),
                       (.182+d*.091,.187+.105*d*d,-.454+.105*d*d,.004,.004)],.6*j,.04,12)
        back.ball((.174,.825,-.414),(.134,.038,.084),GOLD,20,7)
        back.ball((.298,.821,-.407),(.023,.029,.02),WHITE,12,7)
    def sculpt(name,x,y,z):
        k=size.head
        lower=max(0,min(1,(1.06-y)/.28))
        if name=='Hair' and not adult:
            gather=max(0,min(1,(1.012-y)/.34))
            x*=1-.26*gather
            x+=(-1 if x<0 else 1)*gather*.045
            z-=.084*gather
            y-=.16*gather
        if name=='Fringe' and y<1 and z>0 and adult:
            y+=(1-y)*.4
        if name in ('Head','Eyes','Blink','Glasses','Fringe'):
            x*=1-(.134 if adult else .057)*lower
        return x*k*(.9 if adult else .958),size.neck+(y-.82)*k,z*k*(.94 if adult else .97)
    for name in ('Head','Eyes','Blink','Glasses','Fringe','Hair','Whale','Tail'):
        remap(parts[name],lambda x,y,z:sculpt(name,x,y,z))


def hand(m,size,s,child):
    # A cupped palm and five tapered fingers. Local down points to the fingertips.
    x0,y0,z0=m.pivot
    h=size.hand*(1.11 if child else 1.)
    def at(x,y,z):
        return x0+s*x*h,y0-y*h,z0+z*h
    m.loft([(y0-h*y,w*h,d*h,z0+h*z,x0+h*x*s) for y,w,d,x,z in [
        (.575,.053,.169,-.023,.001),(.509,.096,.213,-.006,0),(.369,.115,.22,0,.004),
        (.25,.121,.194,0,0),(.086,.103,.145,0,0),(-.062,.114,.162,0,0)]],SKIN,16)
    for i,(length,z) in enumerate(((.385,.154),(.435,.051),(.392,-.051),(.298,-.148))):
        width=(.061 if i<3 else .054)*h
        curve=.88 if child else 1
        m.tube([(*at(x,.463+t*length,z*f),r*width,r*width*.89) for t,x,f,r in [
            (0,0,1,1.13),(.32,-.008,1.08,1),(.67,-.041*curve,1.13,.86),
            (.91,-.087*curve,1.13,.77),(1,-.102*curve,1.12,.26)]],
            lambda p,a,t:mix(SKIN,'#efb4ab',t**4*.6),8,2,(0,0,1))
    m.tube([(*at(x,y,z),r*h) for x,y,z,r in [
        (-.031,.158,.111,.084),(-.061,.293,.182,.084),(-.121,.397,.233,.069),
        (-.174,.49,.24,.054),(-.188,.519,.231,.016)]],SKIN,10,3,(0,0,1))
    if child:
        # Preserve the generous mitten-like volume of the original while keeping all fingertips.
        m.points=[(x*1.83,y,z*1.37) for x,y,z in m.points]


def sleeve(arm,fore,s,size,adult):
    x=arm.pivot[0]
    shoulder,elbow,wrist=size.shoulder,size.elbow,size.wrist
    radius=.058 if adult else .054
    def paint(p,a,i):
        return mix('#b4c8e6',WHITE,.46+.17*cos(2*a)+.15*i/7)
    arm.loft([(elbow+f*(shoulder-elbow)-(.011 if adult else .006)*max(0,(f-.91)/.26),
               radius*r,radius*d,0,x+s*(.011*(1-f)-.013*max(0,(f-.86)/.31)))
              for f,r,d in [(-.05,.83,.86),(.06,.89,.90),(.16,.87,.87),(.33,.94,.94),
                            (.72,.976,1.04),(.96,.99,1.03),(1.094,.865,.89),(1.15,.601,.589),(1.17,.133,.128)]],
             paint,20)
    fore.ball(fore.pivot,(radius*.875,radius*.88,radius*.912),LINEN,16,8)
    fore.loft([(wrist+f*(elbow-wrist),radius*r,radius*d,.008*(1-f),fore.pivot[0])
               for f,r,d in [(-.04,.65,.69),(-.02,.67,.76),(.064,.67,.73),(.081,.63,.71),(.107,.82,.85),
                             (.192,.865,.843),(.262,.746,.784),(.41,.843,.859),(.72,.94,.984),(.98,.805,.85)]],
              lambda p,a,i:'#7c9fcc' if i==3 else WHITE if i<3 else paint(p,a,i),18)
    fore.ball((fore.pivot[0]+s*.037,wrist+.002,.01),(.005,.007,.007),GOLD,10,5)


def lower(thigh,shin,shoe,parts,size,side,adult):
    x=thigh.pivot[0]
    knee,ankle=size.knee,size.ankle
    def column(part,lo,hi,rows,color):
        part.loft([(lo+t*(hi-lo),r,d,z,x) for t,r,d,z in rows],color,20)
    column(thigh,knee,size.hip,[(-.024,.047,.051,.003),(.042,.056,.059,0),(.21,.059,.065,0),
           (.54,.068,.074,.002),(.82,.076,.086,0),(1,.076,.089,0),(1.093,.066,.074,-.001)],
           '#474a64' if adult else SKIN)
    shin.ball((x,knee,0),(.054,.053,.057),'#474a64' if adult else SKIN,16,9)
    column(shin,ankle,knee,[(-.014,.034,.037,.0),(.18,.035,.04,-.003),(.46,.045,.053,-.008),
          (.64,.054,.062,-.008),(.765,.054,.059,-.006),(.913,.05,.053,0),(1.01,.051,.056,0)],
          '#474a64' if adult else SKIN)
    if not adult:
        column(shin,ankle,knee,[(-.02,.038,.04,0),(.21,.039,.045,0),(.331,.044,.052,-.006),(.38,.047,.055,-.006),
              (.414,.047,.057,-.006),(.44,.049,.059,-.006),(.49,.051,.06,-.007),(.505,.049,.058,-.007)],
              lambda p,a,i:POOL if i in (3,4) else WHITE)
    for key,parent,start,end,rows in [
        ('Trouser',thigh,knee,size.hip,[(-.066,.063,.068,0),(.08,.065,.073,.002),(.125,.068,.076,.001),
          (.394,.072,.079,0),(.772,.081,.098,-.003),(.963,.083,.107,0),(1.09,.079,.09,0)]),
        ('Cuff',shin,ankle,knee,[(.015,.047,.051,0),(.043,.052,.054,0),(.073,.051,.054,0),
           (.101,.048,.052,0),(.14,.058,.065,-.003),(.245,.054,.062,-.011),(.54,.061,.071,-.008),
           (.87,.062,.069,-.003),(1.044,.061,.065,0)])]:
        part=Part(key+side,parent.name,parent.pivot,'sport','Track')
        column(part,start,end,rows,lambda p,a,i:mix(INK,SEA,.18+.32*cos(3*a)))
        part.stroke([(x+(r-.001)*(1 if x>0 else -1),start+t*(end-start),z)
                     for t,r,d,z in rows[1:-1]],.0036,POOL,6,2)
        if key=='Cuff':
            part.ball((x,knee,0),(.062,.067,.069),mix(INK,SEA,.23),20,10)
        parts[part.name]=part
    # A low heel, rolled rubber toe and three laces rather than spherical shoes.
    shoe.loft([(h,w,d,z,x) for h,w,d,z in [
        (0,.047,.112,.049),(.005,.054,.122,.049),(.019,.055,.124,.049),(.024,.054,.123,.049),
        (.029,.054,.121,.049),(.043,.053,.119,.049),(.058,.051,.112,.045),(.065,.049,.094,.032),
        (.077,.048,.076,.018),(.089,.045,.061,.002),(.097,.044,.055,-.002),(.102,.041,.052,-.004)]],
        lambda p,a,i:'#1b2951' if i==0 else LINEN if i<3 else SEA if i==3 else
        (INK if adult else '#4784c5') if i<10 else '#8bcaf6',28)
    for j in range(3):
        z=.049+j*.019
        y=.094-.0075*j
        shoe.stroke([(x-.032,y-.015,z),(x,y,z+.004),(x+.032,y-.015,z)],.0038,WHITE,7)
    shoe.ball((x,.072,-.057),(.024,.016,.007),GOLD,12,7)


def pleats(part,size,adult,dark):
    # Lined skirts open at the hem. A wider underfold maintains coverage on the running stride.
    top=size.waist+.008
    bottom=size.hip-(.386 if adult and dark else .288 if adult else .247)
    width=.294 if adult else .265
    n=20 if adult else 18
    def color(t):
        if dark:
            return mix('#13254e','#314d81',t)
        return mix('#58b6eb','#9c7dd9',t**.72)
    rows=[0,.014,.027,.043,.057,.072,.087,.093,.158,.285,.48,.638,.714,.78,.91,.94,.99,1]
    loops=[]
    for i in [12,8,0,*range(len(rows))]:
        inner=len(loops)<3
        t=rows[i]
        k=max(0,min(1,(1-t)/.88))
        w=(.126 if adult else .12)+(.025*t**2)+(width-.13)*k**.88
        d=.096+.156*k**.87
        ring=[]
        for j in range(n*6):
            a=tau*j/(n*6)
            ripple=cos(n*a)-.39*cos(2*n*a)
            f=1+(.024 if adult else .038)*ripple*k
            if inner:f*=.965
            c=('#90b8d6' if dark else '#ddfaff') if i in (2,3,5,6) else color(t)
            if i>14:c=INK if dark else '#7659b1'
            ring.append(((w*sin(a)*f,bottom+t*(top-bottom)+.004*k*sin(3*a),d*cos(a)*f),
                         INK if inner else mix(c,INK,.16*k*(1-ripple))))
        loops.append(ring)
    part.rings(loops)


def jacket(m,size,adult,formal):
    waist,shoulder=size.waist,size.shoulder
    k=1 if adult else .94
    rows=[(-.224,.177,.117),(-.21,.178,.121),(-.18,.175,.12),(-.075,.157,.107),(.025,.143,.101),
          (.23,.144,.106),(.466,.164,.119),(.612,.176,.123),(.797,.178,.108),(.937,.18,.097),
          (1.025,.153,.085),(1.092,.082,.064)]
    cloth=('#164580' if adult else '#34477c') if formal else ('#3683d0' if adult else '#ffbd38')
    def co(t,w,d,a):
        notch=(.103*max(0,(t-.28)/.81) if formal else .026)
        return (k*w*sin(a)+notch*max(0,cos(a))**7,
                waist+(shoulder-waist)*t,k*d*cos(a)+.01*cos(a))
    for s in (-1,1):
        loops=[]
        # Two thick front panels meet at the back, with an actual folded opening over the shirt.
        for t,w,d in rows:
            layer=[]
            for inner in (False,True):
                for j in (range(17) if not inner else range(16,-1,-1)):
                    a=.032+(pi-.025)*j/16
                    x,y,z=co(t,w,d,a)
                    c=mix(cloth,INK,.4) if inner else mix(cloth,'#ffffff',max(0,.17*cos(3*a)))
                    layer.append(((s*x*(.962 if inner else 1),y,z*(.946 if inner else 1)),c))
            loops.append(layer)
        m.rings(loops,flip=s<0)
        edge=[co(t,w,d,.031) for t,w,d in rows]
        m.stroke([(s*x,y,z+.003) for x,y,z in edge],.0035,GOLD if formal else WHITE,7,2)
        if formal:
            m.tube([(s*x,waist+t*(shoulder-waist),z,.001 if i in (0,4) else .023,.009)
                    for i,(x,t,z) in enumerate([(.012,.297,.123),(.067,.609,.14),(.09,.832,.109),
                                                (.073,.91,.104),(.055,1.08,.065)])],
                   '#4975a6' if adult else '#637db2',9,3)
        m.stroke([(s*.072,waist+.018,.108),(s*.097,waist+.023,.096),(s*.121,waist+.031,.075)],.004,WHITE,7)
    for t in (.085,.25,.397):
        m.ball((.026,waist+t*(shoulder-waist),.119+.021*t),(.008,.008,.006),GOLD,12,7)
    if formal:
        # A double bow for the student, straight ochre silk tie for the adult guide.
        y=shoulder-.042
        if not adult:
            for s in (-1,1):
                m.tube([(0,y,.105,.008,.008),(s*.027,y+.002,.112,.019,.012),(s*.049,y+.01,.1,.025,.009),
                        (s*.054,y+.01,.099,.007,.006)],'#d65776',12,3,(0,1,0))
        m.tube([(0,y,.111,.012,.009),(0,y-.054,.125,.019,.01),(0,y-.095,.135,.024,.009),
                (0,y-.114,.133,.002,.004)],GOLD if adult else '#ce4767',10)
        m.ball((0,y,.122),(.015,.014,.012),'#ffce59' if adult else '#ff93a0',12,7)
    else:
        m.ball((.081,shoulder-.093,.117),(.028,.023,.007),WHITE,16,9)
        m.stroke([(.064,shoulder-.092,.126),(.074,shoulder-.1,.126),(.091,shoulder-.091,.125)],.004,POOL,7)


def uniform(parts,size,adult):
    hip,waist,shoulder=size.hip,size.waist,size.shoulder
    k=1 if adult else .92
    def joint(name,parent,y,outfit='',role='Base',x=0,z=0):
        parts[name]=Part(name,parent,(x,y,z),outfit,role)
        return parts[name]
    pelvis=joint('Hips',None,hip)
    pelvis.loft([(hip-.061,.124,.081),(hip-.029,.151,.099),(hip,.151,.1),(waist-.02,.128,.084),
                 (waist,.121,.085)],INK,28)
    body=joint('Body','Hips',waist)
    body.loft([(waist+(shoulder-waist)*t,w*k,d*k,z) for t,w,d,z in [
        (-.16,.124,.084,.001),(.04,.131,.088,0),(.138,.13,.091,0),(.295,.132,.094,0),
        (.497,.15,.1,.004),(.641,.161,.106,.004),(.763,.164,.099,.003),(.92,.161,.089,0),
        (1,.164,.073,0),(1.066,.114,.062,0),(1.103,.068,.059,0)]],
        lambda p,a,i:mix('#c8d6eb',WHITE,.49+.22*cos(3*a)+.18*i/10),36)
    body.loft([(shoulder,.056,.053),(shoulder+.05,.048,.051),(size.neck+.048,.051,.052)],SKIN)
    for s in (-1,1):
        body.tube([(s*x,shoulder+t,z,r,d) for x,t,z,r,d in [
            (.044,-.078,.11,.003,.002),(.053,-.026,.096,.034,.009),(.069,.013,.053,.025,.013),
            (.052,.034,-.017,.026,.009),(.015,.036,-.049,.014,.01)]],WHITE,12)
    part=joint('Kerchief','Body',waist,'ribbon','Tie')
    scarf(part)
    remap(part,lambda x,y,z:(x*.74,shoulder+(y-.712)*.817,z*.777+.008))
    for t,z in [(.12,.091),(.23,.096),(.363,.103)]:
        part.ball((0,waist+(shoulder-waist)*t,z*k),(.006,.006,.005),GOLD,10,6)
    for dark in (False,True):
        outfit='sailor' if dark else 'ribbon'
        pleats(joint('SkirtDark' if dark else 'Skirt','Hips',hip,outfit,'Pleats'),size,adult,dark)
    jacket(joint('Blazer','Body',waist,'sailor','Pinafore'),size,adult,True)
    jacket(joint('Windbreaker','Body',waist,'sport','Knit'),size,adult,False)
    for s,side in [(-1,'R'),(1,'L')]:
        arm=joint('Arm'+side,'Body',shoulder,x=s*size.sleeve)
        fore=joint('Forearm'+side,arm.name,size.elbow,x=arm.pivot[0]+s*.011)
        sleeve(arm,fore,s,size,adult)
        x=s*size.hip_width
        thigh=joint('Thigh'+side,'Hips',hip,x=x)
        shin=joint('Shin'+side,thigh.name,size.knee,x=x)
        shoe=joint('Shoe'+side,shin.name,size.ankle,'','Sneakers',x)
        lower(thigh,shin,shoe,parts,size,side,adult)


def trims(parts,size,form):
    # Exchangeable starfish pin and a coral bow, both follow the brim, not the head camera.
    for key in ('star','bow'):
        m=Part('StarPin' if key=='star' else 'CoralBow','Whale',(0,.82,0),'','Trim')
        m.accessory=key
        parts[m.name]=m
        if key=='star':
            loops=[]
            for radius,depth in [(.05,-.026),(.91,-.01),(1,.008),(.88,.022),(.43,.036),(.06,.041)]:
                loop=[]
                for i in range(10):
                    a=tau*i/10+pi*.595
                    r=radius*(.119 if i%2==0 else .062)
                    x,y=r*cos(a),r*sin(a)
                    loop.append(((-.286+x*.719-depth*.695,1.375+y,.246+x*.695+depth*.719-.36*y),
                                 mix('#ff821e','#ffed75',depth*16+.38)))
                loops.append(loop)
            m.rings(loops,flip=True)
            for i in range(5):
                a=tau*i/5+pi*.595
                x,y=.045*cos(a),.045*sin(a)
                m.ball((-.314+x*.719,1.375+y,.275+x*.695-.36*y),(.011,.011,.011),WHITE,10,6)
        else:
            for s in [-1,1]:
                m.tube([(-.284,1.376,.263,.021,.017),(-.284+s*.052,1.38+s*.016,.265+s*.049,.071,.031),
                        (-.288+s*.077,1.387+s*.022,.269+s*.074,.079,.029),
                        (-.288+s*.091,1.387+s*.024,.269+s*.09,.025,.017)],
                       lambda p,a,t:mix('#d53f6a','#ff98a1',.4+t*.6),14,4,(0,1,0))
            m.ball((-.303,1.381,.293),(.044,.049,.032),GOLD,14,9)
            m.ball((-.327,1.383,.313),(.022,.029,.018),WHITE,14,8)
        remap(m,lambda x,y,z:(x*size.head*({'child':1.,'student':.958,'adult':.9}[form]),
                              size.neck+(y-.82)*size.head,z*size.head*({'child':1.,'student':.97,'adult':.94}[form])))


def character(form='child'):
    size=SIZES[form]
    if form=='child':
        parts=child_character()
    else:
        parts={}
        adult=form=='adult'
        uniform(parts,size,adult)
        face(parts,size,adult)
    for s,side in [(-1,'R'),(1,'L')]:
        fore=parts['Forearm'+side]
        m=Part('Hand'+side,fore.name,(fore.pivot[0],size.wrist,.013 if form=='child' else .008))
        hand(m,size,s,form=='child')
        parts[m.name]=m
    trims(parts,size,form)
    if size.scale!=1.:
        for part in parts.values():
            remap(part,lambda x,y,z:(x*size.scale,y*size.scale,z*size.scale))
    return parts
