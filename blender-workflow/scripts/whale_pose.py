"""Metric two-link gait shared by the Blender study and the portable glTF clips."""
from math import sin, cos, pi, tau, atan2, acos, hypot

SIDES = ((-1,'R'), (1,'L'))
STRIDE = .602


def gait(t, weight=1.0, breath=0., wave=0.):
    """24 fps sampling is for interchange only. The live player advances by travelled distance."""
    step = t*tau
    sway = sin(step)*weight
    hip_y = .39 - .017*weight*cos(step*2)
    bob = .003*breath*(1-weight)
    poses = {
        'Hips': ((0., hip_y+bob, 0.),(0.,0.,0.)),
        'Body': (None,(.026*weight, -.086*cos(step)*weight, -.028*sway)),
        'Head': (None,(-.024*weight-.016*breath, .053*cos(step)*weight, .04*sway+.064*wave)),
        'Hair': (None,(.037*sway+.025*breath,.049*sway,.034*breath)),
        'Tail': (None,(.056*breath,.058*breath,-.091*breath-.052*sway)),
        'Skirt': (None,(.032*weight, .055*cos(step)*weight, .02*sway))
    }
    for s, side in SIDES:
        cycle=(t+(0 if s==-1 else .5))%1
        swing = max(0,(cycle-.5)*2)
        lift = sin(pi*swing)**2
        # The planted sole moves backwards at walking speed; eased, arced return in swing.
        along = STRIDE*(.25-cycle+swing*swing*(3-2*swing))*weight
        down = hip_y+bob-.06-.084*lift*weight
        bend = acos(min(1.,hypot(down,along)/.35))
        hip = atan2(along,down)+bend
        reach = wave if s==1 else 0
        poses.update({
            'Thigh'+side:(None,(-hip,0.,0.)),
            'Shin'+side:(None,(2*bend,0.,0.)),
            'Shoe'+side:(None,(hip-2*bend,0.,0.)),
            'Arm'+side:(None,(along*2.48-.08+.14*reach,-.59*reach,s*(.418+.021*breath+.047*weight+1.111*reach))),
            'Forearm'+side:(None,(-.202-.08*weight+.09*reach,0.,s*(.018+reach*(.691+.29*sin(tau*t*2)))))
        })
    return poses


def sample(motion,t):
    if motion == 'Walk':
        return gait(t,1.,sin(2*tau*t))
    if motion == 'Wave':
        w = max(0,min(t*5,(1-t)*5,1))
        w *= w*(3-2*w)
        return gait(t,0.,sin(tau*t),w)
    return gait(t,0.,sin(tau*t))
