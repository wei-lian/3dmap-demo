"""Distance-indexed two-link IK, measured shoes and an independent running cycle."""
from math import sin, cos, pi, tau, atan2, acos, hypot, sqrt
from whale_proportions import SIZES

SIDES = ((-1,'R'), (1,'L'))


def smooth(a,b,t):
    x=min(1.,max(0.,(t-a)/(b-a)))
    return x*x*(3-2*x)


def footprint(form,phase,run):
    m=SIZES[form]
    release=.36 if run else .55
    sweep=.60 if run else .66
    toe=(.38 if run else .29) if form=='child' else .68 if run else .448
    heel=.075 if run else .163
    pitch=toe*smooth(release-.17,sweep,phase)-heel*(1-smooth(0,.12,phase))
    pitch-=(toe+heel)*smooth(sweep,.985,phase)
    # Sole support envelope, from the actual loft rings. Roll heel -> ball -> toe.
    rings=([(0,.101,.032),(.008,.107,.032),(.023,.108,.033)] if form=='child'
           else [(0,.112,.049),(.005,.122,.049),(.019,.124,.049)])
    height=max((m.ankle-y)*cos(pitch)+z*sin(pitch)+r*abs(sin(pitch)) for y,r,z in rings)
    length=m.hip-m.ankle
    u=max(0,(phase-release)/(1-release))
    lift=(.174 if run else .075)*length*sin(pi*u)**2
    stride=m.run if run else m.stride
    forward=stride*((.18 if run else .25)-phase+smooth(release,1.,phase))
    if run:
        forward-=.059*length*sin(pi*u)**2
        lift+=.082*length*smooth(.785,.899,phase)*(1-smooth(.91,1.,phase))
    forward+=pitch*(height+m.ankle)*.5
    return forward,height+lift,pitch


def sample(motion,t,form='child'):
    m=SIZES[form]
    child=form=='child'
    run=motion=='Run'
    moving=motion=='Walk' or run
    step=t*tau
    sway=sin(step) if moving else 0.
    drive=cos(step-.13) if moving else 0.
    breath=sin(step*2) if moving else sin(step)
    wave=smooth(.026,.26,t)*(1-smooth(.725,.965,t)) if motion=='Wave' else 0.
    bow=smooth(.075,.415,t)*(1-smooth(.562,.956,t)) if motion=='Bow' else 0.
    length=m.hip-m.ankle
    if run:
        hip_y=m.hip-length*(.051+.061*cos(2*(step-1.03)))
    elif moving:
        hip_y=m.hip-length*(.043+.032*cos(step*2))
    else:
        hip_y=m.hip-m.rest_drop+.002*breath-.012*bow
    feet={}
    for s,side in SIDES:
        phase=(t+(.5 if s==1 else 0))%1
        z,h,angle=footprint(form,phase,run) if moving else (0.,m.ankle,0.)
        feet[side]=(z,h,angle)
        reach=h+sqrt(max(.0,(length-.001)**2-z*z))
        hip_y=min(hip_y,reach)-max(0,.008-abs(hip_y-reach))**2/.032
    lean=(.118 if run else .043 if moving else .012*breath)+(.29 if child else .426)*bow
    poses={
        'Hips':((0.,hip_y*m.scale,0.),(0.,0.,0.)),
        'Body':(None,(lean,-(.143 if run else .086)*drive, -.028*sway+.013*breath)),
        'Head':(None,(-.65*lean-.019*breath+.39*bow,.058*drive+.061*breath,.035*sway+.071*wave)),
        'Hair':(None,(-.034-.053*sway+.021*breath-.105*bow,.059*sway,.038*breath)),
        'Tail':(None,(.089*breath,.073*breath,-.092*breath-.061*sway)),
        'Skirt':(None,(.009*breath,.028*drive,.009*sway))
    }
    if not child:poses['SkirtDark']=poses['Skirt']
    for s,side in SIDES:
        z,h,pitch=feet[side]
        down=hip_y-h
        bend=acos(min(1.,hypot(down,z)/length))
        hip=atan2(z,down)+bend
        reach=wave if s==1 else 0.
        swing=-s*drive
        spread=(.395 if child else .183)+.016*breath+.032*abs(sway)
        lift=(1.157 if child else .83)*reach
        elbow=(1.023 if child else 1.435)*reach
        flick=sin(step*3+.26)*reach
        upper=(.54*swing+.28 if run else .413*swing-.035 if moving else -.058+.019*breath)
        lower=(-1.07+.11*swing if run else -.235+.077*swing if moving else -.127+.021*breath)
        poses.update({
            'Thigh'+side:(None,(-hip,0.,0.)),
            'Shin'+side:(None,(2*bend,0.,0.)),
            'Shoe'+side:(None,(hip-2*bend+pitch,0.,0.)),
            'Arm'+side:(None,(upper+.16*reach-.58*lean,(-.176 if child else -.52)*reach,s*(spread+lift))),
            'Forearm'+side:(None,(lower-.084*reach-.137*bow,0.,s*(.016+elbow+.104*flick))),
            'Hand'+side:(None,(-.064*breath+.063*reach,(1.26 if child else 1.08)*reach+s*(.345 if child else .15),.229*flick-s*.058))
        })
    return poses


def fold(pose):
    """Drive the front pleats with whichever knee is currently flexed."""
    reach=max(-pose['Thigh'+side][1][0] for s,side in SIDES)
    return min(1.,max(0.,(reach-.23)*1.22))
