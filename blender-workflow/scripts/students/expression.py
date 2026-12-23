"""Subtle full-face motion and eye closure in the dressed, posed rest frame."""
import numpy as np
from fit import smooth


def blink_delta(surface, name, rig):
    ear, eye, depth = rig.eye
    x, y, z = surface.xyz.T
    u, v, front = abs(x) - ear, y - eye, z - depth
    dx = np.zeros_like(v)
    # Curve the seam up very slightly at both canthi. The lids close over the eye;
    # there is no reduction of the head, and the brows remain free to move.
    k = rig.person.height/1.76
    line = k*(-.0039 + .0019*np.minimum(1., (u/(.014*k))**2))
    if name == 'Iris':
        dy = .97*(line-v)
        dz = np.full_like(dy, -.0038*k)
    elif name == 'Lashes':
        dy = .72*(line-v)
        dz = .0034*k*np.exp(-np.square(u/.014))
    else:
        weight = smooth((.020*k-abs(u))/(.008*k))*smooth((front-.007*k)/(.006*k))
        weight *= smooth((.016*k-abs(v+.001*k))/(.009*k))
        dy = weight*(line-v)*.985
        dz = .0016*k*weight
    return np.column_stack((dx,dy,dz))


def blink_curve(clip, duration):
    # Separate timings keep a blink fast on a long idle; a respectful pause during a bow.
    if clip == 'Bow':
        seq = [(0.,0.),(.26,0.),(.342,1.),(.604,1.),(.698,0.),(1.,0.)]
    elif clip in ('Idle','Wave'):
        t = .67 if clip=='Idle' else .16
        seq = [(0.,0.),(t-.064/duration,0.),(t,1.),(t+.033/duration,1.),(t+.141/duration,0.),(1.,0.)]
    else:
        seq = [(0.,0.),(1.,0.)]
    return [t*duration for t,w in seq], [w for t,w in seq]


def expression(surface,rig):
    """Two smile creases and a small lip-corner lift fitted to the head width."""
    x,y,z = surface.xyz.T
    k=rig.person.height/1.76
    u,v=(abs(x)/k-.019),((y-rig.eye[1])/k+.062)
    lift=np.exp(-np.square(u/.012)-np.square(v/.015))*smooth((z-rig.eye[2])/.016)
    y+=.00155*k*lift
    x+=np.sign(x)*.00083*k*lift
