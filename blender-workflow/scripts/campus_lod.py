"""Distant views of the planting kit, with the near meshes' pivots and scale."""

from math import cos, sin, tau
from random import Random

from campus_planting import STEEL, ENAMEL, _around, _board, _branch, _cluster, _sleeve, _trunk


def _broadleaf(m, ginkgo):
    # Four overlapping lobes preserve a broken silhouette, including from overhead.
    rng = Random(349 if ginkgo else 773)
    if ginkgo:
        lower = ('#506735', '#70833d', '#8b9e42', '#a7b54b', '#b9c85d')
        upper = ('#756d39', '#9a9144', '#b5a943', '#d4bd51', '#e4ce69')
        lobes = [((-2.74, 13.83, -1.61), (3.8, 5.25, 4.32)),
                 ((2.87, 14.04, -1.16), (4.01, 5.58, 4.47)),
                 ((-.22, 14.86, 2.7), (4.6, 5.42, 3.26)),
                 ((.36, 18.62, -.08), (4.08, 4.38, 4.28))]
    else:
        lower = ('#245846', '#366b4d', '#458052', '#5c965a', '#79a966')
        upper = ('#335f48', '#447c52', '#589354', '#70a75d', '#8bbc70')
        lobes = [((-3.14, 14.69, -2.48), (4.42, 5.13, 5.16)),
                 ((3.66, 15.23, -1.56), (5.81, 5.25, 5.82)),
                 ((-.26, 15.66, 3.08), (6.27, 5.3, 4.21)),
                 ((.68, 19.23, -.34), (6.09, 4.77, 5.88))]
    _trunk(m, [(0, 0, 0, .73 if ginkgo else .93), (.14, 14.21, .08, .34)], 4)
    for i, (p, size) in enumerate(lobes):
        if i < 2:
            _branch(m, (0, 6.28+i*.76, 0), p, .32, .14, 3)
        _cluster(m, rng, p, size, upper if i >= (2 if ginkgo else 3) else lower,
                 6 if i == 3 else 5, deep=False)


def _cedar(m):
    _trunk(m, [(0, 0, 0, .85), (0, 14.8, 0, .3)], 4)
    shades = ('#246454', '#2d755f', '#40866d', '#559676')
    # Vary the tier angles to retain the drooping branch tips in silhouette.
    for layer in range(5):
        y = 5.72 + layer*3.515
        r = 6.35 - layer*1.03
        tip, bottom = (-.22, y+6.22, .2), (0, y+.78, 0)
        count = (12, 10, 10, 10, 8)[layer]
        rim = [_around(.12, y+.7*(i%2), 0, r*(1-.2*(i%2)), i*tau/count+layer*.47)
               for i in range(count)]
        if layer == 0:
            # Match the four broadest branches of the full canopy.
            rim[0], rim[6] = (6.45, 5.56, 0), (-5.56, 6.12, 0)
            rim[3], rim[9] = (.18, 5.73, 5.6), (.18, 6.27, -6.03)
        for i, point in enumerate(rim):
            m.face([bottom, rim[i-1], point], '#1e5146')
            m.face([tip, point, rim[i-1]], shades[(i+layer) % 4])


def _lantern(m):
    # A continuous bent profile reaches the same emitter centre as the near lamp.
    sweep = [(0, 0, .84, 0), (2.56, 0, .46, 0), (14.55, 0, .31, 0),
             (16.85, .95, .28, tau/8), (17.8, 3.92, .18, tau/4)]
    _sleeve(m, [[(r*cos(i*tau/4), y-r*sin(i*tau/4)*sin(a), z+r*sin(i*tau/4)*cos(a))
                 for i in range(4)] for y, z, r, a in sweep], (STEEL, ENAMEL, STEEL))
    lens = 'lit:#ffe2a1'
    profiles = [(17.11, .54, 1.12), (17.38, .94, 1.47), (17.93, .48, .88)]
    rings = [[(w*s, y, 4.54+d*t) for s, t in ((-1,-1), (1,-1), (1,1), (-1,1))]
             for y, w, d in profiles]
    m.face(rings[0], lens)
    for color, lo, hi in zip((lens, STEEL), rings, rings[1:]):
        for i in range(4):
            m.face([lo[i-1], hi[i-1], hi[i], lo[i]], color)
    m.face(rings[-1][::-1], ENAMEL)


def _bench(m):
    for x in (-4.2, 4.2):
        m.box((x, .92, .11), (.45, 1.84, 2.36), STEEL)
    m.box((0, 1.91, .15), (11, .32, 2.54), '#b47a49', '#be8352')
    _board(m, (0, 3.08, -1.17), (11, 2.39, .37), '#ad7044', .17)
    m.box((0, 1.58, .08), (8.53, .4, .29), ENAMEL)


def _bin(m):
    m.box((0, 1.49, 0), (4.16, 2.98, 1.96), '#6c8690', '#1b3139')
    m.box((0, 3.36, -.49), (3.96, 1, .68), STEEL)
    m.box((0, 3.92, 0), (4.4, .24, 2.1), ENAMEL)
    for x, color in ((-1.015, '#288f89'), (1.015, '#4781ad')):
        m.box((x, 2.56, 1.01), (1.88, .37, .12), color)


def _planter(m):
    m.box((0, .94, 0), (7.89, 1.88, 2.39), '#967050')
    m.box((0, 1.94, 0), (8, .263, 2.5), '#e3dcc7', '#654937')
    for x in (-2.54, 0, 2.54):
        ring = [(x+1.48*cos(i*tau/6), 2.57, 1.19*sin(i*tau/6)) for i in range(6)]
        for i, point in enumerate(ring):
            m.face([(x, 1.56, 0), ring[i-1], point], '#436e43')
            m.face([(x+.14, 3.48 if x else 3.65, .08), point, ring[i-1]],
                   '#7da55a' if i%2 else '#59884c')


def build_lods(make):
    """Register all lower-detail alternatives without changing the original assets."""
    _broadleaf(make('camphor_far'), False)
    _broadleaf(make('ginkgo_far'), True)
    _cedar(make('cedar_far'))
    _lantern(make('lantern_far'))
    _bench(make('bench_far'))
    _bin(make('bin_far'))
    _planter(make('planter_far'))
    # The outer streets share a very small tree instead of a solid polyhedron.
    grove = make('grove_far')
    _trunk(grove, [(0,0,0,.74),(.15,11,0,.32)], 3)
    _cluster(grove, Random(82), (0,12.9,0),(6.7,7.1,6.4),
             ('#2b5846','#34664b','#42795c','#578961','#779962'),4,deep=False)
