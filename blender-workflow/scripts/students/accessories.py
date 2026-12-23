"""Glasses and over-ear headphones built around each wearer's eye line and skull."""
from math import pi, sin, cos
import numpy as np
from rig import X, Y, Z, SIDES, unit
from sources import Surface


class Trim:
    def __init__(self, rig):
        self.rig = rig
        self.xyz, self.faces = [], []

    def bridge(self, rows, cols, start, closed=False):
        for k in range(rows if closed else rows - 1):
            i, j = start + k * cols, start + (k + 1) % rows * cols
            for n in range(cols):
                m = (n + 1) % cols
                self.faces.extend([(i + n, i + m, j + m), (i + n, j + m, j + n)])

    def tube(self, path, radius, axis, closed=False, steps=7):
        points = np.array(path)
        start = len(self.xyz)
        for i, v in enumerate(points):
            before = points[i - 1] if i or closed else v
            after = points[(i + 1) % len(points)] if i + 1 < len(points) or closed else v
            tangent = unit(after - before)
            u = unit(np.cross(tangent, axis))
            w = np.cross(tangent, u)
            for t in np.arange(steps) * 2 * pi / steps:
                self.xyz.append(v + (cos(t) * u + sin(t) * w) * radius)
        self.bridge(len(points), steps, start, closed)

    def disc(self, center, size, steps=20):
        start = len(self.xyz)
        for pitch in np.linspace(-pi / 2 + .001, pi / 2 - .001, 12):
            for t in np.arange(steps) * 2 * pi / steps:
                self.xyz.append(center + size * np.array([sin(pitch), cos(pitch) * cos(t), cos(pitch) * sin(t)]))
        self.bridge(12, steps, start)

    def flush(self, kit, title, material, kind, bone='head', outfit=''):
        influences = np.zeros((len(self.xyz), len(self.rig.index)))
        influences[:, self.rig.index[bone]] = 1.
        ids = np.array(self.faces)
        mesh = Surface(np.array(self.xyz), None, np.stack((ids, ids), axis=2), influences)
        kit.surface(title, mesh, material, accessory=kind, uniform=outfit)


def make_accessories(kit, rig, hair):
    frame, metal, cups, band = [Trim(rig) for _ in range(4)]
    eye = rig.eye
    k = rig.person.height / 1.76
    z = eye[2] + .037 * k
    origin = Y * eye[1] + Z * z
    def delta(x, y, depth):
        return origin + k * np.array([x, y, depth])
    for side, s in SIDES:
        def polar(t):
            def power(val):
                return np.sign(val) * abs(val) ** .79
            x = .034 + .0256 * power(cos(t))
            return delta(x * s, .0195 * power(sin(t)) - .002, -.009 * (x / .06) ** 2)
        frame.tube([polar(t) for t in np.arange(36) * pi / 18], .00126 * k, Z, True)
        frame.tube([delta(s * x, y, depth) for x, y, depth in [
            (.058, .004, -.008), (.067, .004, -.010), (.072, .004, -.022),
            (.076, .004, -.055), (.079, .002, -.105), (.079, -.014, -.123)]], .0016 * k, Y)
        metal.disc(delta(s * .062, .004, -.008), k * np.array([.002, .001, .001]))
    frame.tube([delta(.009 * cos(t), .004 + .0034 * sin(t), -.001)
                for t in np.linspace(0., pi, 8)], .00112 * k, Z)
    frame.flush(kit, 'OpticalFrame', kit.material('Obsidian', color=(.033, .035, .044), rough=.29,
                                               metal=.35, double=True), 'glasses')
    metal.flush(kit, 'OpticalHinges', kit.material('Gold', color=(.78, .59, .27), rough=.22,
                                                 metal=.66, double=True), 'glasses')

    depth = rig.joints['head'][2] - .009 * k
    center = Y * (eye[1] - .019 * k) + Z * depth
    height = hair.xyz[:, 1].max() - center[1] + .004
    width = (.103 if rig.person.gender == 'female' else .107) * k
    for offset in (-.009, 0., .009):
        band.tube([center + np.array([width * cos(t), height * sin(t), offset])
                   for t in np.linspace(.12, pi - .12, 30)], .005, Z)
    for _, s in SIDES:
        cups.disc(center + s * width * X, k * np.array([.023, .05, .041]))
        band.disc(center + s * (width + .014) * X, k * np.array([.012, .039, .032]))
        cups.disc(center + s * (width + .025) * X, k * np.array([.003, .01, .01]))
    cups.flush(kit, 'StudioEarCups', kit.material('Graphite', color=(.023, .038, .052), rough=.56,
                                                double=True), 'audio')
    band.flush(kit, 'StudioBand', kit.material('Silver', color=(.43, .52, .64), rough=.32, metal=.32,
                                             double=True), 'audio')
