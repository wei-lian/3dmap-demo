"""Pose-space tailoring in metres. Reduce intersections without clipping the silhouette."""
import numpy as np


def smooth(value):
    t = np.clip(value, 0., 1.)
    return t * t * (3. - 2. * t)


def comb(hairdo, rig):
    """将长发从后领引出，下半段混合胸椎与头部权重，避免转头穿入背部。"""
    x, y, z = hairdo.xyz.T
    style = rig.person.hair
    eye = rig.eye[1]
    if style == 'bob01':
        center = rig.eye[2] - .089
        a = np.arctan2(x, z - center)
        radius = np.hypot(x, z - center)
        factor = smooth((.114 + eye - y) / .112)
        a -= .79 * np.exp(-((a + .04) / 1.31) ** 2) * factor
        hairdo.xyz[:, 0] = np.sin(a) * radius * .965
        hairdo.xyz[:, 2] = np.cos(a) * radius + center
    if style in ('long01', 'ponytail01'):
        curtain = style == 'long01'
        down = smooth((eye - y - .025) / .21)
        rear = smooth((.025 - z) / .080)
        # Blend a smooth curved guide over the shoulder blades with the existing strand flow.
        projected = (-.128 if curtain else -.113) + .027 * (x / .135) ** 2
        projected += .013 * np.exp(-((y - 1.11) / .18) ** 2) if curtain else 0.
        if curtain:
            projected -= .021 * smooth((1.04 - y) / .14)
        curl = .006 * np.sin(x * 113. + y * 14.) * (1 if curtain else .45)
        z += down * rear * (projected - .65 * z - .004 + curl)
        follow = .94 * smooth((eye - y - .075) / .21) * rear
        hairdo.influence[:, rig.index['head']] = 1. - follow
        hairdo.influence[:, rig.index['spine01']] = follow


def hide_undersleeve(base, combos, rig):
    """在短袖的上臂环下留出约 2 cm 内衬，肩部仍由衣服覆盖。"""
    shoulder = rig.joints['upperarm01.L']
    elbow = rig.joints['lowerarm01.L']
    cutoff = shoulder[1] - (shoulder[1] - elbow[1]) * (.51 if rig.person.gender == 'female' else .35)
    coords = base.xyz[base.triangles[:, :, 0]].mean(axis=1)
    inside = ((np.abs(coords[:, 0]) > abs(shoulder[0]) * .78) & (coords[:, 1] > cutoff) &
              (coords[:, 1] < shoulder[1] + .065))
    combos[inside] &= ~2
    x, y, z = base.xyz.T
    t = np.clip((y - elbow[1]) / (shoulder[1] - elbow[1]), 0., 1.)
    cx = (elbow[0] * (1 - t) + shoulder[0] * t) * np.sign(x)
    cz = elbow[2] * (1 - t) + shoulder[2] * t
    start = .32 if rig.person.gender == 'female' else .38
    tuck = .28 * smooth((t - start) / .24) * smooth((np.abs(x) - shoulder[0] * .73) / .036)
    tuck *= 1 - smooth((y - shoulder[1]) / .078)
    x += (cx - x) * tuck
    z += (cz - z) * tuck
