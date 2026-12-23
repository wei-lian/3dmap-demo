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
    # Break up the forehead edge along the comb direction. Taper the temples into sideburns.
    if style in ('short01','short04','short02','ponytail01','long01'):
        front = smooth((z-rig.eye[2]+.045)/.046)
        near = smooth((eye+.108-y)/.052) * smooth((y-eye+.004)/.041)
        k = front * near
        wave = .00165*np.sin(x*214+y*52) + .00085*np.sin(x*567-y*37)
        if style=='short01':
            y += k*(wave-.009-.011*np.exp(-((x+.026)/.026)**2))
            z += k*(.008+.004*np.sin(63*x+24*y))
        elif style=='short04':
            y += k*(.65*wave-.012-.0028*np.cos(87*x))
            z += k*(.004+.0056*np.exp(-np.square(x/.039)))
        elif style=='short02':
            y += k*(.77*wave+.0032*np.sin(67*x)+.0035-.011*np.exp(-np.square((x-.024)/.026)))
            z += k*.0021
        else:
            y += k*(wave-.003-.003*np.cos(x*137))
            z += k*.003
    if style == 'bob01':
        center = rig.eye[2] - .089
        a = np.arctan2(x, z - center)
        radius = np.hypot(x, z - center)
        factor = smooth((.114 + eye - y) / .112)
        a -= .79 * np.exp(-((a + .04) / 1.31) ** 2) * factor
        hairdo.xyz[:, 0] = np.sin(a) * radius * .965
        hairdo.xyz[:, 2] = np.cos(a) * radius + center
        edges=smooth((eye+.03-y)/.125)
        x*=1.-.139*edges
        y+=edges*(.012+.0047*np.sin(x*131+z*253))
        z-=edges*.008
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


def shape_brows(mesh,rig):
    # Give the fine textured brow cards a shallow arch and separate them from the face.
    x,y,z=mesh.xyz.T
    k=rig.person.height/1.76
    t=np.clip((np.abs(x)/k-.009)/.044,0.,1.)
    weight={'qing':1.03,'yue':1.21,'he':1.17,'chuan':1.01,'yan':1.01,'chen':1.04}[rig.person.key]
    y+=(y-np.mean(y))*(weight-1.)
    if rig.person.key=='qing':y+=k*(.00156-.00235*np.exp(-((t-.689)/.22)**2))
    y+=k*(.0008+.00052*np.sin(3.14159*t)-.00069*t)
    z+=.0011*k


def lapel_clearance(coat,rig):
    """Leave the folded front of the lapel clear of the shirt beneath it."""
    uv=coat.uv[coat.triangles[:,:,1]]*1024.
    u,v=np.moveaxis(uv,-1,0)
    collar=(((u>730)&(u<845)&(v<340))|((u>299)&(u<399)&(v<335)))
    ids=np.unique(coat.triangles[:,:,0][collar])
    x,y,z=coat.xyz[ids].T
    k=rig.person.height/1.76
    amt=smooth((z-.09)/.048)*smooth((.092*k-abs(x))/.045)
    amt*=np.exp(-np.square((y/k-1.307)/.116))
    coat.xyz[ids,2]+=(.008 if rig.person.gender=='female' else .004)*amt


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
