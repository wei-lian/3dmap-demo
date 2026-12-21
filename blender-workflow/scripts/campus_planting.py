"""Campus plants and pavement furniture. Y up, +Z toward the roadway."""

from math import cos, sin, tau, hypot
from random import Random


BARK = ('#695345', '#78614b', '#846b55', '#665046')
STEEL = '#334855'
ENAMEL = '#536b77'
METAL = '#93a8a9'
BRASS = '#ce995e'


def _around(x, y, z, radius, a):
    return x + radius * cos(a), y, z + radius * sin(a)


def _sleeve(m, rings, palette):
    """Join matching profiles and close both ends, including the underside."""
    n = len(rings[0])
    for lo, hi in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            m.face([lo[i], hi[i], hi[j], lo[j]], palette[i % len(palette)])
    lo, hi = rings[0], rings[-1]
    for i in range(1, n - 1):
        m.face([lo[0], lo[i], lo[i+1]], palette[0])
        m.face([hi[0], hi[i+1], hi[i]], palette[-1])


def _trunk(m, profile, n=7, palette=BARK):
    _sleeve(m, [[_around(x, y, z, r, tau*i/n) for i in range(n)]
                for x, y, z, r in profile], palette)


def _branch(m, start, end, r, tip, n=5):
    # Rotate the cross-section perpendicular to the limb even on nearly horizontal twigs.
    dx, dy, dz = (b - a for a, b in zip(start, end))
    length, run = hypot(dx, dy, dz), hypot(dx, dz)
    u = (dz / run, 0, -dx / run)
    v = (dx * dy / run / length, -run / length, dz * dy / run / length)
    rings = []
    for p, radius in ((start, r), (end, tip)):
        rings.append([tuple(p[k] + radius * (cos(tau*i/n)*u[k] + sin(tau*i/n)*v[k])
                            for k in range(3)) for i in range(n)])
    _sleeve(m, rings, BARK)


def _cluster(m, rng, p, size, palette, n=7, *, deep=True):
    """Asymmetric leaf masses with staggered rings and a dark lower skirt."""
    x, y, z = p
    w, h, d = size
    start = rng.uniform(0, tau)
    profile = [(-.59, .74), (.02, 1), (.59, .78)] if deep else [(-.38, .87), (.4, .95)]
    rings = []
    for layer, (dy, scale) in enumerate(profile):
        ring = []
        for i in range(n):
            a = start + tau * (i + (layer % 2) * .45 + rng.uniform(-.09, .09)) / n
            r = scale * rng.uniform(.82, 1.13)
            ring.append((x+w*r*cos(a), y+h*(dy+rng.uniform(-.17, .17)), z+d*r*sin(a)))
        rings.append(ring)
    bottom = (x, y-h, z)
    top = (x+w*rng.uniform(-.23, .23), y+h, z+d*rng.uniform(-.23, .23))
    for i in range(n):
        j = (i+1) % n
        m.face([bottom, rings[0][i], rings[0][j]], palette[0])
        for k, (lo, hi) in enumerate(zip(rings, rings[1:])):
            # Keep diagonals short when adjacent rings are offset in opposite directions.
            a, b, c, d = lo[i], hi[i], hi[j], lo[j]
            pair = ([a, b, d], [d, b, c]) if k % 2 == 0 else ([a, b, c], [a, c, d])
            for face in pair:
                tone = (k+1 if deep else 2) + rng.choice((0, 0, 1))
                m.face(face, palette[tone])
        m.face([top, rings[-1][j], rings[-1][i]], rng.choice(palette[-2:]))


def _camphor(m):
    rng = Random(773)
    leaf = ('#245846', '#366b4d', '#458052', '#5c965a', '#79a966')
    light = ('#335f48', '#447c52', '#589354', '#70a75d', '#8bbc70')
    _trunk(m, [(0, 0, 0, 1.1), (-.08, 1.38, 0, .73), (.16, 7.1, -.1, .59),
               (-.21, 10, .24, .49), (.52, 17.3, -.16, .21)], 8)
    for i in range(7):
        a = i * tau / 7 + rng.uniform(-.14, .14)
        h = rng.uniform(12.9, 15.7)
        end = _around(0, h, 0, rng.uniform(4.05, 4.7), a)
        _branch(m, (.05, 6.45 + i*.44, 0), end, .43 - i*.02, .11)
        _cluster(m, rng, end, (3.75, 3.47+rng.random(), 3.55), leaf)
        if i % 2 == 0:
            side = _around(0, h+.79, 0, 6.23, a+.27)
            _cluster(m, rng, side, (2.17, 2.18, 2.03), leaf, 5, deep=False)
    for i in range(4):
        p = _around(.16, 17.68 + .57*i, .21, 3.17, i*tau/4+.64)
        _cluster(m, rng, p, (4.36, 3.49, 4.12), light if i % 2 else leaf)
    _cluster(m, rng, (.68, 20.48, -.34), (4.64, 3.52, 4.27), light, 8)


def _ginkgo(m):
    rng = Random(349)
    low = ('#506735', '#70833d', '#8b9e42', '#a7b54b', '#b9c85d')
    gold = ('#756d39', '#9a9144', '#b5a943', '#d4bd51', '#e4ce69')
    _trunk(m, [(0, 0, 0, .88), (.07, 1.07, .02, .53), (-.16, 8, .08, .45),
               (.27, 14, 0, .28), (.36, 20.1, -.1, .11)])
    # Upright branch fans taper to the tip. Early autumn colour starts at the top.
    for layer, count in enumerate((6, 5, 4)):
        for i in range(count):
            a = i*tau/count + layer*1.42 + rng.uniform(-.16, .16)
            y = 11.82 + 3.45*layer + i*.42
            end = _around(.05, y, 0, 3.58-.88*layer, a)
            _branch(m, (layer*.15, y-6.2, 0), end, .255-.035*layer, .072, 4)
            leaves = gold if i % 3 + layer >= 2 else low
            _cluster(m, rng, end, (3.07-.36*layer, 3.6-.47*layer, 2.78-.31*layer),
                     leaves, 7, deep=False)
    _cluster(m, rng, (.36, 20.43, -.08), (2.14, 2.57, 2.39), gold, 7, deep=False)


def _cedar(m):
    rng = Random(998)
    _trunk(m, [(0, 0, 0, .99), (0, 1.1, 0, .65), (.14, 10, -.22, .43),
               (-.28, 22.7, .25, .1)])
    shades = ('#1e5146', '#246454', '#2d755f', '#40866d', '#559676')
    for layer in range(9):
        y, r = 5.86 + layer*1.9575, 5.85 - .56*layer
        x, z = .18*cos(layer), .15*sin(layer)
        if layer == 0:
            for i in range(7):
                _branch(m, (0, y-.66, 0), _around(x, y+.73, z, r*.65, i*tau/7), .24, .09, 4)
        tip, bottom = (x-.23, y+4.48, z+.24), (x, y+.68, z)
        rim, shoulder = [], []
        n = 16
        for i in range(n):
            a = i*tau/n + layer*.57
            dy = rng.uniform(-.45, .45)
            # Longer hanging bough tips alternate with gaps between whorls.
            rim.append(_around(x, y+dy+(i%2)*.93, z, r*(1-.33*(i%2))*rng.uniform(.91, 1.08), a))
            shoulder.append(_around(x, y+1.97+dy*.43, z, r*rng.uniform(.43, .58), a+.05))
        for i in range(n):
            j = (i+1) % n
            m.face([bottom, rim[i], rim[j]], shades[0])
            m.face([rim[i], shoulder[i], rim[j]], rng.choice(shades[1:4]))
            m.face([rim[j], shoulder[i], shoulder[j]], rng.choice(shades[1:3]))
            m.face([tip, shoulder[j], shoulder[i]], rng.choice(shades[2:]))


def _grove(m):
    rng = Random(82)
    tones = ('#2b5846', '#34664b', '#42795c', '#578961', '#739d6e')
    _trunk(m, [(0, 0, 0, .72), (0, 12, .06, .32)], 4)
    for p, size in (((-2.37, 10.27, -.74), (4.25, 4.96, 5.1)),
                    ((2.51, 11.71, 1.12), (4.16, 5.23, 4.78)),
                    ((.28, 15.66, -.89), (4.92, 4.34, 4.85))):
        _cluster(m, rng, p, size, tones, 5, deep=False)


def _lantern(m):
    # Sweep the fluted, tapered shaft continuously into its road-facing arm.
    sweep = [(0, 0, .46, 0), (2, 0, .36, 0), (14.55, 0, .235, 0)]
    for i in range(1, 6):
        a = i*tau/20
        sweep.append((14.55 + 3.25*sin(a), 3.25*(1-cos(a)), .235-i*.012, a))
    sweep.append((17.8, 4.5, .18, tau/4))
    rings = []
    for y, z, r, a in sweep:
        rings.append([(r*cos(i*tau/8), y-r*sin(i*tau/8)*sin(a), z+r*sin(i*tau/8)*cos(a))
                      for i in range(8)])
    _sleeve(m, rings, (STEEL, ENAMEL, STEEL, STEEL))
    _trunk(m, [(0, 0, 0, .84), (0, .26, 0, .84), (0, .51, 0, .58), (0, 2.54, 0, .49)], 8, (STEEL,))
    _trunk(m, [(0, 2.47, 0, .53), (0, 2.67, 0, .53)], 8, (BRASS,))
    m.box((0, 1.41, .514), (.42, 1.24, .096), ENAMEL)
    m.box((0, 1.8, .566), (.17, .06, .035), METAL)
    cap = [(17.35, .84, 1.48), (17.51, .94, 1.54), (17.81, .73, 1.31), (17.93, .38, .8)]
    _sleeve(m, [[(w*cos(i*tau/10), y, 4.54+d*sin(i*tau/10)) for i in range(10)]
                for y, w, d in cap], (ENAMEL, STEEL, STEEL, ENAMEL, STEEL))
    _sleeve(m, [[(w*cos(i*tau/10), y, 4.54+d*sin(i*tau/10)) for i in range(10)]
                for y, w, d in [(17.11, .54, 1.12), (17.38, .81, 1.4)]], ('lit:#ffe2a1',))


def _board(m, center, size, colour, lean):
    x, y, z = center
    w, h, d = (v/2 for v in size)
    _sleeve(m, [[(x+s*w, y+dy, z+t*d-dy*lean) for s, t in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
                for dy in (-h, h)], (colour,))


def _bench(m):
    slats = ('#96603c', '#b47a49', '#c88c58', '#b87543')
    for i, colour in enumerate(slats):
        m.box((0, 1.95, 1.13-.65*i), (11, .23, .577), colour)
    for i in range(3):
        _board(m, (0, 2.55+.705*i, -1-.12*i), (11, .626, .225), slats[i+1], .17)
    for x in (-4.2, 4.2):
        m.box((x, .145, .12), (.48, .29, 2.52), STEEL)
        m.box((x, 1.7, .12), (.41, .29, 2.56), ENAMEL)
        for s in (-1, 1):
            _board(m, (x, .94, .12+s*.89), (.41, 1.61, .36), STEEL, s*.17)
        _board(m, (x, 2.95, -1.27), (.37, 2.57, .26), ENAMEL, .17)
        m.box((x, 2.34, .89), (.26, 1.27, .24), STEEL)
        m.box((x, 2.97, -.068), (.36, .195, 2.21), ENAMEL)
    m.box((0, 1.5, 0), (8.42, .31, .29), STEEL)


def _bin(m):
    m.box((0, .18, 0), (4.26, .36, 1.92), STEEL)
    m.box((0, 1.58, 0), (4.16, 2.68, 1.87), ENAMEL)
    m.box((0, 2.92, 0), (4.21, .17, 1.92), STEEL)
    for s, colour in [(-1, '#288f89'), (1, '#4781ad')]:
        x = s*1.015
        m.box((x, 1.59, .953), (1.89, 2.32, .086), '#79959d')
        m.box((x, 2.97, .06), (1.67, .12, 1.24), '#1b3139')
        m.box((x, 2.56, 1.01), (1.88, .37, .09), colour)
        m.box((x, 2.55, 1.064), (.55, .115, .036), '#f2e7cf')
        m.box((x+.67*s, 1.87, 1.025), (.105, .52, .103), STEEL)
    for x in (-2.01, 0, 2.01):
        m.box((x, 3.37, -.33), (.152, 1, .81), STEEL)
    m.box((0, 3.92, 0), (4.4, .24, 2.1), ENAMEL)


def _planter(m):
    rng = Random(932)
    m.box((0, .16, 0), (7.55, .32, 2.17), STEEL)
    m.box((0, 1.04, 0), (7.89, 1.67, 2.39), '#bbb6a8')
    for s in (-1, 1):
        m.box((0, 1.94, s*1.137), (8, .263, .233), '#e3dcc7')
        m.box((s*3.88, 1.94, 0), (.24, .263, 2.06), '#e3dcc7')
        for i in range(3):
            m.box((0, .6+i*.465, s*1.2), (7.29, .38, .088), '#967050')
    m.box((0, 1.895, 0), (7.61, .118, 2.04), '#654937')
    greens = ('#305941', '#436e43', '#59884c', '#7da55a', '#a6c168')
    for i in range(8):
        y = rng.uniform(2.39, 2.83)
        p = (-3.18+.913*i, y, .2*(-1)**i)
        _cluster(m, rng, p, (.88, .84, .99), greens, 5, deep=False)


def build_planting(make):
    """Register each reusable mesh once. Positions and scale belong to instances."""
    _camphor(make('camphor'))
    _ginkgo(make('ginkgo'))
    _cedar(make('cedar'))
    _grove(make('grove'))
    _lantern(make('lantern'))
    _bench(make('bench'))
    _bin(make('bin'))
    _planter(make('planter'))
