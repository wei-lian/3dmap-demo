"""Three interchangeable uniforms for a single reusable joint hierarchy."""
from math import sin, cos, pi
from whale_mesh import Part, mix, ramp
from whale_head import SKIN, WHITE, head, glasses, hair, hat

CLOTH = '#f6f8ff'
SHADOW = '#c1cee8'
SHOE = '#2b509c'
GOLD = '#ffad24'


def bands(t, colors):
    return ramp([(0,colors[0]),(.36,colors[1]),(.88,colors[2]),(1,colors[2])],t)


def skirt(m):
    rows=[(.318,.254,.213),(.323,.258,.218),(.33,.256,.216),(.337,.254,.214),(.343,.252,.212),
          (.347,.25,.21),(.354,.246,.206),(.362,.242,.203),(.368,.239,.2),(.377,.235,.196),
          (.388,.23,.193),(.421,.209,.173),(.461,.179,.155),(.492,.158,.127),
          (.505,.15,.117),(.511,.149,.115),(.523,.146,.114),(.534,.144,.113)]
    # Pleats are part of the continuous silhouette. The underside closes at the waist.
    def form(p,a,i):
        spread=1-min(1,i/14)
        t=(min(1.,(.5-p[1])/.182))**.5 if p[1]<.5 else 0
        f=1+.043*cos(16*a)*t-.021*cos(32*a)*t
        return p[0]*f,p[1]+.006*sin(a*4)*spread,p[2]*f
    def paint(p,a,i):
        t=max(0,min(1,(p[1]-.318)/.193))
        c=bands(t,['#55acdf','#8ba2ea','#bd7ec4'])
        if i in (2,3,6,7):
            c='#bdeeff'
        if i in (0,1,14,17):
            c=mix(c,'#3e367c',.38)
        return mix(c,'#3a4676',(.5-.5*cos(16*a))*max(0,1-t**3)*.39)
    # The narrow inner skirt is open at the bottom, with a turned seam.
    loops=[]
    for k in [13,11,0,*range(len(rows))]:
        inner=len(loops)<3
        row=rows[k]
        loop=[]
        for j in range(96):
            a=j*2*pi/96
            x,y,z=form((row[1]*sin(a),row[0],row[2]*cos(a)),a,k)
            if inner:
                loop.append(((x*.955,y+.002,z*.955),'#605e97'))
            else:
                loop.append(((x,y,z),paint((x,y,z),a,k)))
        loops.append(loop)
    m.rings(loops)


def jumper(m):
    # V-neck vest worn over the same collared blouse.
    def form(p,a,i):
        drop=.13*max(0,cos(a))**9*max(0,(i-3)/4)
        return (p[0],p[1]-drop,p[2]+.009*max(0,cos(a)))
    m.loft([(.457,.165,.141),(.464,.166,.141),(.49,.164,.135),
            (.518,.157,.127),(.56,.153,.122),(.641,.156,.124),
            (.693,.171,.119),(.727,.144,.104)],
           lambda p,a,i:('#ffbf3f' if i<2 else '#ffdf79' if i<5 else '#ffec9c'),48,form)
    for s in (-1,1):
        m.stroke([(s*.112,.718,.058),(s*.064,.682,.11),(.0,.594,.137)],.01,'#ee9b27')
    m.stroke([(0,.593,.136),(0,.627,.14)],.004,'#fff5b8')


def scarf(m):
    m.loft([(.711,.108,.108),(.737,.119,.113),(.76,.106,.093),(.768,.084,.076)],GOLD)
    for s in (-1,1):
        m.tube([(s*.103,.746,.021,.023,.021),(s*.086,.744,.082,.023,.023),
                (s*.049,.723,.116,.024,.018),(0,.705,.13,.019,.015)],'#ffce49',10)
    m.tube([(-.008,.697,.136,.022,.009),(-.042,.659,.146,.033,.009),
            (-.095,.637,.15,.036,.01),(-.142,.634,.154,.039,.009),(-.16,.65,.155,.001,.002)],
           lambda p,a,t:mix('#e6891a','#ffdc61',t),10,3,(0,1,0))
    m.tube([(.002,.7,.13,.021,.008),(-.009,.641,.152,.024,.012),
            (-.034,.579,.157,.026,.009),(-.055,.531,.173,.035,.008),
            (-.088,.503,.164,.001,.002)],'#ffbb30')
    m.ball((-.002,.705,.147),(.036,.031,.023),'#ffdb6a')
    m.stroke([(-.115,.604,.15),(-.121,.633,.164),(-.123,.666,.158)],.003,'#fff0a6',6,2)


def straps(m):
    for s in (-1,1):
        m.tube([(s*x,y,z,.022,.009) for x,y,z in [
            (.092,.51,.089),(.095,.6,.105),(.098,.691,.084),(.109,.726,.052),(.107,.741,0),
            (.106,.721,-.059),(.091,.666,-.087),(.057,.593,-.115),(.015,.514,-.12)
        ]],'#174b87')
        m.ball((s*.094,.533,.101),(.014,.014,.008),'#ffda84',12,6)
    m.loft([(.506,.152,.122),(.516,.153,.123),(.53,.148,.118)],'#184279')
    m.tube([(0,.713,.114,.016,.012),(0,.675,.139,.049,.014),(0,.649,.13,.003,.006)],'#50a7e7')


def shorts(m):
    m.loft([(.325,.098,.095),(.331,.098,.095),(.339,.099,.097),(.345,.099,.096),
            (.351,.099,.096),(.359,.1,.099),(.387,.1,.103),(.428,.096,.112),
            (.459,.086,.104),(.472,.074,.092)],
           lambda p,a,i:'#71bfed' if i in (1,2,4,5) else '#1559b8',24,
           lambda p,a,i:(p[0]+m.pivot[0],p[1],p[2]))


def arms(arm,fore,s):
    arm.ball((s*.145,.675,0),(.067,.061,.071),CLOTH)
    arm.loft([(.539,.063,.061,0,s*.158),(.565,.071,.068,0,s*.158),
              (.61,.069,.07,0,s*.157),(.659,.068,.072,0,s*.15),
              (.696,.058,.064,0,s*.146),(.731,.028,.033,0,s*.135)],
             lambda p,a,i:mix(SHADOW,WHITE,i/3),16)
    fore.ball((s*.158,.544,0),(.06,.056,.06),CLOTH)
    fore.loft([(.408,.038,.04),(.416,.044,.044),(.441,.047,.05),(.456,.055,.055),
               (.47,.062,.057),(.516,.061,.068),(.552,.061,.06)],
              lambda p,a,i:SHADOW if i in (0,2) else '#fafbff',16,
              lambda p,a,i:(p[0]+s*.158,p[1],p[2]+.013*(1-i/6)))
    fore.ball((s*.158,.389,.013),(.04,.054,.037),SKIN)
    fore.ball((s*.15,.393,.045),(.02,.033,.019),'#ffd4c5',12,7)
    for j in range(3):
        fore.ball((s*(.14+j*.017),.355,.007),(.014,.019+j*.002,.022),SKIN,9,5)


def legs(thigh, shin, shoe, x):
    thigh.loft([(.231,.048,.047),(.244,.057,.052),(.29,.061,.055),(.36,.065,.064),
                (.406,.064,.063),(.44,.058,.056)],SKIN,16,lambda p,a,i:(p[0]+x,p[1],p[2]))
    shin.ball((x,.233,0),(.055,.054,.052),SKIN)
    shin.loft([(.062,.043,.044),(.134,.048,.049),(.19,.055,.054),(.222,.053,.05),(.239,.051,.051)],
              SKIN,16,lambda p,a,i:(p[0]+x,p[1],p[2]))
    shin.loft([(.053,.046,.05),(.094,.049,.05),(.116,.058,.055),(.131,.055,.053),
               (.146,.057,.054),(.154,.059,.056),(.16,.055,.053)],
              lambda p,a,i:'#9bbce9' if i in (4,5) else WHITE,16,
              lambda p,a,i:(p[0]+x,p[1],p[2]))
    def squash(p,a,i):
        return p[0]+x,p[1],p[2]
    shoe.loft([(0,.064,.101,.032),(.008,.072,.107,.032),(.023,.073,.108,.033),
               (.03,.071,.106,.033),(.043,.07,.103,.032),(.061,.068,.1,.032),
               (.072,.064,.086,.025),(.082,.061,.061,.002),(.087,.058,.054,-.002)],
              lambda p,a,i:('#1c3261' if i==0 else '#e6f5ff' if i<3 else '#284b8c' if i<5 else '#4e81c8'),24,squash)
    for j in range(2):
        z=.067+j*.019
        shoe.stroke([(x-.034,.071-j*.006,z),(x,.081-j*.006,z+.003),(x+.034,.071-j*.006,z)],.004,WHITE,7)
    shoe.ball((x,.071,-.062),(.028,.018,.009),'#65c5ed',12,6)


def character():
    parts = {}
    def joint(name,parent,pivot,outfit='',role='Base'):
        parts[name] = Part(name,parent,pivot,outfit,role)
        return parts[name]
    hip=(0,.41,0)
    waist=(0,.508,0)
    neck=(0,.82,0)
    pelvis=joint('Hips',None,hip)
    pelvis.loft([(.357,.113,.071),(.399,.143,.092),(.455,.142,.107),(.51,.136,.108)],'#23427b',24)
    body=joint('Body','Hips',waist)
    body.loft([(.473,.131,.094),(.5,.143,.112),(.522,.15,.115),(.574,.138,.112),(.625,.143,.112),
               (.673,.148,.109),(.698,.161,.092),(.724,.135,.082),(.743,.082,.072)],
              lambda p,a,i:mix(SHADOW,WHITE,.27+min(i,6)/6),28)
    body.loft([(.716,.057,.058),(.805,.057,.057),(.856,.055,.055)],SKIN,20)
    for s in (-1,1):
        body.tube([(s*.058,.686,.117,.003,.005),(s*.061,.713,.09,.046,.013),
                   (s*.081,.748,.041,.035,.018),(s*.056,.757,-.052,.035,.015)],'#fcfeff',10)
    scarf(joint('Kerchief','Body',waist,'ribbon','Tie'))
    straps(joint('Braces','Body',waist,'sailor','Pinafore'))
    jumper(joint('Vest','Body',waist,'sport','Knit'))
    skirt(joint('Skirt','Hips',hip,'ribbon sailor','Pleats'))
    head(joint('Head','Body',neck),joint('Eyes','Head',(0,1.045,.28),'','Iris'),
         joint('Blink','Head',(0,1.045,.28)))
    glasses(joint('Glasses','Head',neck))
    hair(joint('Fringe','Head',neck),joint('Hair','Head',(0,1.189,-.12)))
    hat(joint('Whale','Head',neck,'','Marine'),joint('Tail','Whale',(.16,1.359,-.238),'','Marine'))
    for s,suffix in [(-1,'R'),(1,'L')]:
        arm=joint('Arm'+suffix,'Body',(s*.147,.68,0))
        fore=joint('Forearm'+suffix,arm.name,(s*.158,.54,0))
        arms(arm,fore,s)
        x=s*.078
        thigh=joint('Thigh'+suffix,'Hips',(x,.41,0))
        shin=joint('Shin'+suffix,thigh.name,(x,.235,0))
        shoe=joint('Shoe'+suffix,shin.name,(x,.06,0),'','Sneakers')
        legs(thigh,shin,shoe,x)
        shorts(joint('Shorts'+suffix,thigh.name,(x,.41,0),'sport','Pinafore'))
    return parts
