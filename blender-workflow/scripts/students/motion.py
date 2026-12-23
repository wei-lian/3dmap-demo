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

    def pose(self, clip, t):
        a, j = 2 * pi * t, self.joints
        walk, wave = clip == 'Walk', clip == 'Wave'
        hello = ease(.04, .28, t) * (1 - ease(.71, .95, t)) if wave else 0.
        rot = {}
        pelvis = j['Hips'].copy()
        feet = {}
        if walk:
            rot['Hips'] = rotation(Y, -.085 * cos(a)) @ rotation(Z, .044 * sin(a))
            pelvis[0] += .023 * sin(a)
            pelvis[1] -= .038 + .027 * cos(2 * a)
        else:
            rot['Hips'] = rotation(Y, .025 + .008 * sin(a)) @ rotation(Z, .012 * cos(a))
            pelvis += np.array([-.01 + .005 * sin(a), -.006 + .0015 * cos(a), .0025 * cos(a)])
        for side, s in SIDES:
            hip, knee, ankle, upper, lower = self.legs[side]
            phase = (t + (0 if s > 0 else .5)) % 1.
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

        breathe = .008 * sin(a)
        chest = rotation(X, .052 if walk else breathe) @ rotation(Y, .09 * cos(a) if walk else -.02)
        rot['spine03'] = rot['Hips'].T @ chest
        rot['spine01'] = rotation(Z, -.017 * sin(a) if walk else .014 * cos(a))
        rot['neck01'] = rotation(X, -.025 if walk else .003 + breathe)
        rot['head'] = (rotation(Y, -.062 * cos(a) if walk else .08 * sin(a))
                       @ rotation(Z, .03 * hello) @ rotation(X, -.025 if walk else .05 * hello))
        for side, s in SIDES:
            swing = s * cos(a - .1) if walk else 0.
            # Clear the widest jacket hem as the hand passes the hip.
            female = self.rig.person.gender == 'female'
            clearance = .035 if female else .018
            if walk and female:
                clearance += .055 * max(0., s * sin(a + .37)) ** 2
            up = rotation(X, .36 * swing - .064 + breathe) @ rotation(Z, s * (.025 + clearance))
            low = rotation(X, -.105 + .12 * swing if walk else -.028)
            wrist = rotation(Y, s * .035)
            if s > 0 and wave:
                # Lift the elbow away from the torso and turn the palm towards the viewer.
                arm, elbow, hand = (j[k + '.L'] for k in ('upperarm01', 'lowerarm01', 'wrist'))
                lift = align(elbow - arm, np.array([.59, -.56, .57]))
                direction = np.array([-.01, .95, .30])
                forearm = basis(direction, -X) @ basis(hand - elbow, Z).T
                palm = basis(Y + X * .29 * sin(6 * a), -X) @ basis(-Y + .12 * Z, Z - .17 * X).T
                up = up @ mix_quat(up.T @ lift, hello)
                low = low @ mix_quat(low.T @ lift.T @ forearm, hello)
                wrist = wrist @ mix_quat(wrist.T @ forearm.T @ palm, hello)
                for digit in range(2, 6):
                    for n, amount in enumerate((.22, .245, .08), 1):
                        rot[f'finger{digit}-{n}.L'] = rotation(Z, amount * (.57 + .16 * digit) * hello)
            rot['upperarm01.' + side] = up
            rot['lowerarm01.' + side] = low
            rot['wrist.' + side] = wrist
        return pelvis, rot

    def clips(self):
        for name, frames, duration in [('Idle', 48, 3.8), ('Walk', 36, 1.), ('Wave', 60, 2.45)]:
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
