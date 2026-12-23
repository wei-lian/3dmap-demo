"""Retarget HM08 weights to a standing humanoid. Y up, walking toward +Z."""
import math
import numpy as np

SIDES = (('L', 1.), ('R', -1.))
I = np.eye(3)
X, Y, Z = I


def unit(v):
    return v / max(np.linalg.norm(v), 1e-10)


def rotation(axis, angle):
    x, y, z = unit(axis)
    k = np.array([[0., -z, y], [z, 0., -x], [-y, x, 0.]])
    return I + math.sin(angle) * k + (1 - math.cos(angle)) * k @ k


def align(a, b):
    a, b = unit(a), unit(b)
    return rotation(np.cross(a, b), math.acos(np.clip(a @ b, -1., 1.)))


def basis(direction, toward):
    a = unit(direction)
    c = unit(np.cross(a, toward))
    return np.column_stack((a, np.cross(c, a), c))


def quaternion(m):
    """返回 glTF 的 x y z w 四元数，兼容翻腕动作超过 90 度的情况。"""
    if np.trace(m) > 0.:
        s = math.sqrt(1 + np.trace(m)) * 2.
        return np.array([(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s,
                         (m[1, 0] - m[0, 1]) / s, .25 * s])
    i = int(np.argmax(m.diagonal()))
    j, k = (i + 1) % 3, (i + 2) % 3
    s = 2. * math.sqrt(1 + m[i, i] - m[j, j] - m[k, k])
    result = np.empty(4)
    result[i], result[j], result[k] = .25 * s, (m[j, i] + m[i, j]) / s, (m[k, i] + m[i, k]) / s
    result[3] = (m[k, j] - m[j, k]) / s
    return result


def dq_skin(vertices, weights, transforms):
    """首次收拢 A 姿势用双四元数，防止手肘扭转时袖口塌陷。运行端用标准 glTF 蒙皮。"""
    real = np.array([quaternion(r) for r, t in transforms])
    real *= np.where(real[:, 3:] < 0, -1., 1.)
    trans = np.array([t for r, t in transforms]) * .5
    dual = np.column_stack((np.cross(trans, real[:, :3]) + real[:, 3:] * trans,
                            -np.sum(trans * real[:, :3], axis=1)))
    q = weights @ real
    norm = np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-10)
    q /= norm
    d = (weights @ dual) / norm
    v, w = q[:, :3], q[:, 3:]
    moved = vertices + 2 * np.cross(v, np.cross(v, vertices) + w * vertices)
    return moved + 2 * (w * d[:, :3] - v * d[:, 3:] + np.cross(v, d[:, :3]))


def mapped_bone(name):
    key, _, side = name.partition('.')
    if key.startswith(('upperarm', 'lowerarm', 'upperleg', 'lowerleg', 'neck')):
        return key[:-2] + '01' + ('.' + side if side else '')
    if key.startswith(('foot', 'toe')):
        return 'foot.' + side
    if key.startswith('metacarpal'):
        return 'wrist.' + side
    if key.startswith('finger') or key in ('wrist', 'clavicle'):
        return name
    if key == 'shoulder01':
        return 'clavicle.' + side
    if key in ('root', 'pelvis', 'spine05'):
        return 'Hips'
    if key in ('spine04', 'spine03', 'spine02'):
        return 'spine03'
    if key in ('spine01', 'breast'):
        return 'spine01'
    return 'head'


class Rig:
    def __init__(self, person, lib, base):
        def joint(name, part='head'):
            marker = lib.skeleton['bones'][name][part]
            return np.mean(base.xyz[lib.skeleton['joints'][marker]], axis=0)

        self.person = person
        self.parents = {'Hips': None, 'spine03': 'Hips', 'spine01': 'spine03',
                        'neck01': 'spine01', 'head': 'neck01'}
        for side, sign in SIDES:
            for chain in [('spine01', 'clavicle', 'upperarm01', 'lowerarm01', 'wrist'),
                          ('Hips', 'upperleg01', 'lowerleg01', 'foot')]:
                parent = chain[0]
                for name in chain[1:]:
                    bone = name + '.' + side
                    self.parents[bone] = parent
                    parent = bone
            for digit in range(1, 6):
                parent = 'wrist.' + side
                for segment in range(1, 4):
                    bone = f'finger{digit}-{segment}.{side}'
                    self.parents[bone] = parent
                    parent = bone
        self.index = {k: i for i, k in enumerate(self.parents)}
        hips = (joint('upperleg01.L') + joint('upperleg01.R')) * .5
        source = {k: joint(k) if k != 'Hips' else hips for k in self.parents}
        weights = np.zeros((len(base.xyz), len(self.parents)), dtype=np.float32)
        for key, rows in lib.weights.items():
            idx, w = np.asarray(rows).T
            weights[idx.astype(int), self.index[mapped_bone(key)]] += w
        base.influence = weights / weights.sum(axis=1, keepdims=True)
        self.eye = joint('eye.L')
        self.scale = person.height / (base.xyz[:13338, 1].max() - base.xyz[:13338, 1].min())
        self.shoes = lib.part('shoes05', base)
        self.transform = {}
        self.joints = {}
        self.ankles = {}
        for name in ('Hips', 'spine03', 'spine01', 'neck01', 'head'):
            self.transform[name] = (I, np.zeros(3))
            self.joints[name] = source[name]

        def set_bone(name, matrix, pivot=None):
            if pivot is None:
                r, t = self.transform[self.parents[name]]
                pivot = r @ source[name] + t
            self.joints[name] = pivot
            self.transform[name] = (matrix, pivot - matrix @ source[name])

        is_female = person.gender == 'female'
        for side, s in SIDES:
            def key(name):
                return name + '.' + side
            arm, elbow, wrist = (source[key(n)] for n in ('upperarm01', 'lowerarm01', 'wrist'))
            set_bone(key('clavicle'), rotation(Z, -.034 * s))
            # Slightly forward forearm; the thumb faces the direction of travel.
            fore = wrist - elbow
            upper = elbow - arm
            desired_upper = np.array([(.258 if is_female else .175) * s, -1., -.123])
            desired_lower = np.array([-.014 * s, -1., .225])
            set_bone(key('upperarm01'), basis(desired_upper, desired_lower) @ basis(upper, fore).T)
            hand_across = source[key('finger2-1')] - source[key('finger5-1')]
            fore_r = basis(desired_lower, Z - .14 * s * X) @ basis(fore, hand_across).T
            set_bone(key('lowerarm01'), fore_r)
            palm = source[key('finger3-1')] - wrist
            hand_r = basis(-Y + .10 * Z, Z + .07 * s * X) @ basis(palm, hand_across).T
            set_bone(key('wrist'), hand_r)
            for digit in range(1, 6):
                for segment in range(1, 4):
                    bend = (-.04, .015, .08)[segment - 1] if digit == 1 else (
                        (.04, .245, .365)[segment - 1] * (.57 + .16 * digit))
                    together = (-.44, -.14, -.03, .067, .16)[digit - 1]
                    set_bone(key(f'finger{digit}-{segment}'), rotation(X, -together) @ rotation(Z, -s * bend) @ hand_r)

            thigh, knee, ankle = (source[key(n)] for n in ('upperleg01', 'lowerleg01', 'foot'))
            neutral = np.array([.028 * s, -1., .083])
            set_bone(key('upperleg01'), align(knee - thigh, neutral))
            set_bone(key('lowerleg01'), align(ankle - knee, np.array([.001 * s, -1., -.083])))
            set_bone(key('foot'), rotation(Y, s * .062))
            self.ankles[side] = self.joints[key('foot')]

        self.matrices = [self.transform[key] for key in self.parents]
        self.bind_shoes()
        shoes = dq_skin(self.shoes.xyz, self.shoes.influence, self.matrices)
        self.origin = np.array([0., shoes[:, 1].min(), np.mean([a[2] for a in self.ankles.values()])])
        self.joints = {k: self.world(v) for k, v in self.joints.items()}
        self.eye = self.world(self.eye)
        self.stride = round(person.height * .748, 4)
        self.run_stride = round(person.height * 1.071, 4)

    def bind_shoes(self):
        # Keep soles rigid. Only the sock above the ankle follows the lower leg.
        shoe = self.shoes
        shoe.influence.fill(0.)
        for side, s in SIDES:
            mask = shoe.xyz[:, 0] * s > 0.
            y = shoe.xyz[mask, 1]
            fade = np.clip((y - y.min() - .81) * 1.75, 0, 1)
            shoe.influence[mask, self.index['foot.' + side]] = 1. - fade
            shoe.influence[mask, self.index['lowerleg01.' + side]] = fade
            # Tuck socks underneath the jeans, leaving the leather at full width.
            r, t = self.transform['foot.' + side]
            pivot = r.T @ (self.ankles[side] - t)
            shrink = .52 * np.clip((y - y.min() - .82) * 3.4, 0., 1.)
            for axis in [0, 2]:
                shoe.xyz[mask, axis] += shrink * (pivot[axis] - shoe.xyz[mask, axis])

    def world(self, xyz):
        return (xyz - self.origin) * self.scale

    def pose(self, mesh, rigid=None):
        if rigid:
            mesh.influence.fill(0.)
            mesh.influence[:, self.index[rigid]] = 1.
        mesh.xyz = self.world(dq_skin(mesh.xyz, mesh.influence, self.matrices))
        return mesh
