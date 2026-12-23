"""Ground-aware walk cycle and campus gestures, with an editable glTF skeleton."""
from math import cos, sin, pi, sqrt
import numpy as np
from rig import I, X, Y, Z, SIDES, unit, align, basis, rotation, quaternion


def ease(start, end, t):
    u = min(1., max(0., (t - start) / (end - start)))
    return u * u * (3 - 2 * u)


def mix_quat(matrix, weight):
    q = quaternion(matrix)
    return rotation(q[:3], 2 * weight * np.arccos(np.clip(q[3], -1., 1.)))


class Motion:
    def __init__(self, rig):
        self.rig = rig
        self.joints = rig.joints
        self.legs = {}
        self.sole = {}
        for side, sign in SIDES:
            hip, knee, ankle = (self.joints[k + '.' + side] for k in ('upperleg01', 'lowerleg01', 'foot'))
            self.legs[side] = (hip, knee, ankle, np.linalg.norm(knee - hip), np.linalg.norm(ankle - knee))
            shoe = rig.shoes.xyz
            self.sole[side] = shoe[shoe[:, 0] * sign > 0] - ankle

    def contact(self, side, phase):
        """脚底支撑期间保持世界坐标不动，按鞋底实测高度由后跟滚到前掌。"""
        _, _, ankle, _, _ = self.legs[side]
        roll = (-.19 * (1. - ease(0., .11, phase)) + .76 * ease(.36, .66, phase)
                - .95 * ease(.66, 1., phase))
        turn = rotation(X, roll)
        shoe = self.sole[side]
        rise = -np.min(shoe @ turn[1])
        t = min(1., max(0., (phase - .56) / .44))
        lift = .092 * sin(pi * t) ** 2
        forward = self.rig.stride * (.25 - phase + ease(.56, 1., phase))
        forward += roll * (rise + ankle[1]) * .5
        x = (.065 + .022 * sin(pi * t) ** 2) * (1 if side == 'L' else -1)
        return np.array([x, rise + lift, forward]), turn

    def running_contact(self, side, phase):
        """Jog with midfoot support, push off, flight and a short backswing before landing."""
        _, _, ankle, upper, lower = self.legs[side]
        sole = self.sole[side]
        roll = (-.044 * (1. - ease(0., .09, phase)) + .91 * ease(.19, .566, phase)
                - .954 * ease(.566, .927, phase))
        turn = rotation(X, roll)
        rise = -np.min(sole @ turn[1])
        swing = max(0., (phase - .353) / .647)
        stretch = sin(pi * swing) ** 2
        stride = self.rig.run_stride
        forward = stride * (.1435 - phase + ease(.353, 1., phase))
        forward += roll * (rise + ankle[1]) * .5 - .063 * stretch
        height = (upper + lower) * (.203 * stretch + .069 * ease(.76, .886, phase)
                                    * (1. - ease(.913, 1., phase)))
        x = (.052 + .034 * stretch) * (1 if side == 'L' else -1)
        return np.array([x, rise + height, forward]), turn

    def pose(self, clip, t):
        a, j = 2 * pi * t, self.joints
        walk, wave, run = clip == 'Walk', clip == 'Wave', clip == 'Run'
        moving = walk or run
        hello = ease(.041, .287, t) * (1 - ease(.677, .962, t)) if wave else 0.
        bow = ease(.062, .405, t) * (1 - ease(.544, .958, t)) if clip == 'Bow' else 0.
        vitality = {'tee': 1.08, 'knit': .945, 'coat': .884}[self.rig.person.style]
        phase_shift = .16 if self.rig.person.gender == 'female' else .0
        rot = {}
        pelvis = j['Hips'].copy()
        feet = {}
        if run:
            rot['Hips'] = rotation(Y, -.115 * cos(a)) @ rotation(Z, .047 * sin(a - .24))
            pelvis[0] += .018 * sin(a - .23)
            pelvis[1] -= .072 + .034 * cos(2 * (a - .96))
        elif walk:
            rot['Hips'] = rotation(Y, -.085 * cos(a)) @ rotation(Z, .044 * sin(a))
            pelvis[0] += .023 * sin(a)
            pelvis[1] -= .038 + .027 * cos(2 * a)
        else:
            weight = sin(a + phase_shift) * (1. - bow) + .4 * hello
            rot['Hips'] = rotation(Y, .026 + .025 * weight) @ rotation(Z, .018 * weight)
            pelvis += np.array([-.009 + .018 * weight, -.009 + .0025 * cos(a) - .018 * bow,
                                .003 * cos(a) - .045 * bow])
        for side, s in SIDES:
            hip, knee, ankle, upper, lower = self.legs[side]
            phase = (t + (0 if s > 0 else .5)) % 1.
            if run:
                goal, turning = self.running_contact(side, phase)
            else:
                goal, turning = self.contact(side, phase) if walk else (ankle, I)
            feet[side] = (goal, turning)
            rel = rot['Hips'] @ (hip - j['Hips'])
            d = goal - (pelvis + rel)
            reach = sqrt(max(0., (upper + lower - .002) ** 2 - d[0] ** 2 - d[2] ** 2))
            # Smooth minimum for the vertical hip trajectory at heel strike.
            limit = goal[1] + reach - rel[1]
            pelvis[1] -= max(.0, .012 - abs(pelvis[1] - limit)) ** 2 / .048
            pelvis[1] = min(limit, pelvis[1])

        for side, s in SIDES:
            hip, knee, ankle, upper, lower = self.legs[side]
            goal, turning = feet[side]
            origin = pelvis + rot['Hips'] @ (hip - j['Hips'])
            axis = unit(goal - origin)
            length = np.linalg.norm(goal - origin)
            reach = (upper ** 2 - lower ** 2 + length ** 2) / (2 * length)
            pref = Z + s * .13 * X
            direction = unit(pref - axis * (pref @ axis))
            bend = origin + axis * reach + direction * sqrt(max(0., upper ** 2 - reach ** 2))
            thigh = align(knee - hip, bend - origin)
            calf = align(ankle - knee, goal - bend)
            rot['upperleg01.' + side] = rot['Hips'].T @ thigh
            rot['lowerleg01.' + side] = thigh.T @ calf
            rot['foot.' + side] = calf.T @ turning

        breathe = .0125 * sin(a + phase_shift)
        lean = .135 if run else .047 if walk else .312 * bow + breathe
        twist = (.117 if run else .075)*cos(a-.12) if moving else -.024-.021*sin(a)+.055*hello
        chest = rotation(X, lean) @ rotation(Y, twist)
        rot['spine03'] = rot['Hips'].T @ chest
        counter = -.022*sin(a) if moving else -.016*sin(a+phase_shift) - .04*hello
        rot['spine01'] = rotation(Z, counter) @ rotation(X, .098*bow + .4*breathe)
        rot['neck01'] = rotation(X, -.49*lean if moving else .076*bow - .5*breathe)
        glance = .034*sin(a) if moving else .128*sin(a+.031)*(1.-hello)*(1.-bow)
        nod = .038*sin(a*2-.3)*hello + .126*bow + .013*sin(2*a)
        rot['head'] = (rotation(Y, -.78*twist + glance)
                       @ rotation(Z, .034 * hello - .54*counter)
                       @ rotation(X, nod - (.41*lean if moving else breathe)))
        for side, s in SIDES:
            swing = s * cos(a - .137) if moving else .038*s*sin(a+phase_shift)
            shoulder = (.054 if run else .031) * swing + .46*breathe
            rot['clavicle.' + side] = rotation(Y, s*shoulder) @ rotation(Z, s*(.59*breathe + (.045*hello if s>0 else 0.)))
            # Clear the widest jacket hem as the hand passes the hip.
            female = self.rig.person.gender == 'female'
            clearance = .035 if female else .018
            if walk and female:
                clearance += .055 * max(0., s * sin(a + .37)) ** 2
            if run:
                lift = .508 * swing * vitality + .263 - .056*cos(2*a)
                elbow = -.942 + .149*s*cos(a-.487)
                clearance += .021
            else:
                lift = .39*swing*vitality - .055 + breathe - .238*bow
                elbow = -.117+.101*s*cos(a-.417) if walk else -.043 + .025*sin(a+.4*s) - .151*bow
            if not wave:
                clearance += .024
            if run:
                clearance += (.133 if female else .067)*(.58+.42*sin(a+.25)**2)
            up = rotation(X, lift) @ rotation(Z, s*(.023+clearance))
            low = rotation(X, elbow) @ rotation(Y, -.14*s if run else -.029*s)
            wrist = rotation(Y, s*(.055-.033*swing)) @ rotation(X, .047*swing-.043*breathe)
            for digit in range(1, 6):
                curl = (.86 if run else .193 if walk else .087) + .042*swing + .023*sin(a+.24*digit)
                if digit == 1:
                    curl *= .30
                for segment, amount in enumerate((.55, .8, .285), 1):
                    rot[f'finger{digit}-{segment}.'+side] = rotation(Z, -s*amount*curl*(.594+.118*digit))
            if s > 0 and wave:
                # Lift the elbow away from the torso and turn the palm towards the viewer.
                arm, elbow, hand = (j[k + '.L'] for k in ('upperarm01', 'lowerarm01', 'wrist'))
                flick = sin(a*3.92-1.41)
                lift = align(elbow - arm, np.array([.59+.052*flick, -.49+.059*cos(a*2), .54]))
                direction = np.array([.159*flick, .97, .26])
                forearm = basis(direction, -X) @ basis(hand - elbow, Z).T
                palm = basis(Y + X * .364 * sin(a*3.92-1.73) + .065 * Z, -X) @ basis(-Y + .12 * Z, Z - .17 * X).T
                up = up @ mix_quat(up.T @ lift, hello)
                low = low @ mix_quat(low.T @ lift.T @ forearm, hello)
                wrist = wrist @ mix_quat(wrist.T @ forearm.T @ palm, hello)
                for digit in range(2, 6):
                    for n, amount in enumerate((.22, .245, .08), 1):
                        rot[f'finger{digit}-{n}.L'] = (rot[f'finger{digit}-{n}.L']
                            @ rotation(Z, amount*(.57+.16*digit)*hello)
                            @ rotation(X, (digit-3.43)*.045*hello if n==1 else 0.))
            rot['upperarm01.' + side] = up
            rot['lowerarm01.' + side] = low
            rot['wrist.' + side] = wrist
        return pelvis, rot

    def clips(self):
        for name, frames, duration in [('Idle', 72, 3.8), ('Walk', 36, 1.), ('Wave', 60, 2.45),
                                      ('Run', 36, .737), ('Bow', 48, 2.18)]:
            data = {}
            times = np.linspace(0., duration, frames + 1)
            for i in range(frames + 1):
                pos, rot = self.pose(name, i / frames)
                data.setdefault(('Hips', 'translation'), []).append(pos)
                for bone, matrix in rot.items():
                    track = data.setdefault((bone, 'rotation'), [])
                    q = quaternion(matrix)
                    track.append(-q if track and track[-1] @ q < 0. else q)
            yield name, times, data
