"""Four reusable street buildings. Coordinates match the map (+Y up, +Z street)."""
from random import Random


def _pane(m, side, u, y, width, height, depth, color):
    """Wall inset/trim plane, oriented outwards on each of the four elevations."""
    x0, x1, y0, y1 = u - width / 2, u + width / 2, y - height / 2, y + height / 2
    # Local horizontal points to the viewer's right even on the rear wall.
    nx, nz = ((0, 1), (1, 0), (0, -1), (-1, 0))[side]
    m.face([(nx * depth + nz * x, v, nz * depth - nx * x)
            for x, v in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))], color)


def _glass(seed):
    """A stable apartment light pattern. Most rooms stay dark after dusk."""
    random = Random(seed)

    def sample():
        n = random.random()
        return 'warm:#ffce87' if n < .2 else 'cool:#9dcbef' if n < .3 else 'window:#84aac4'

    return sample


def _hip(m, center, half_width, half_depth, top, rise, colors):
    """Closed four-pitch roof with a gentle break in the pitch and a ridge cap."""
    cx, cz = center

    def rim(w, d, y):
        return [(cx + a * w, y, cz + b * d) for a, b in ((-1, -1), (-1, 1), (1, 1), (1, -1))]

    high = max(half_width * .44, half_width - half_depth)
    base = rim(half_width, half_depth, top - .7)
    m.face(base[::-1], colors[0])
    for ring, color in (
        (rim(half_width, half_depth, top), colors[0]),
        (rim(half_width * .73 + high * .27, half_depth * .73, top + rise * .16), colors[1]),
        (rim(high, .38, top + rise), colors[2]),
    ):
        for i in range(4):
            j = (i + 1) % 4
            m.face([base[i], base[j], ring[j], ring[i]], color)
        base = ring
    m.face(base, colors[0])
    m.box((cx, top + rise + .16, cz), (high * 2 + 1.6, .65, 1.05), colors[0])


def _courtyard(m):
    # Jiangnan stucco house, glazed timber windows, stepped end walls and tile cap.
    glass = _glass(96)
    tile, wood, lime = '#364654', '#754933', '#e9e5d9'
    m.box((0, 10, 0), (59, 20, 30), lime)
    m.box((0, .73, 0), (59.8, 1.46, 30.5), '#82908d')
    m.box((0, 10.2, 0), (60.1, .77, 30.94), wood)
    for side in range(4):
        front = side in (0, 2)
        depth = 15 if front else 29.5
        for x in ((-23, -12, 0, 12, 23) if front else (-6.9, 6.9)):
            for floor in range(2):
                if side == 0 and x == 0 and floor == 0:
                    continue
                y = floor * 10 + 5.6
                _pane(m, side, x, y, 7.1, 5.75, depth + .08, wood)
                _pane(m, side, x, y, 6.22, 4.85, depth + .15, glass())
                _pane(m, side, x, y, .38, 5.1, depth + .23, wood)
        if front:
            for x in (-28.5, -17.6, -6.1, 6.1, 17.6, 28.5):
                _pane(m, side, x, 10.8, .73, 18.4, 15.13, wood)
    # A ridged two-slope roof. Its solid white ends fill the exposed gable.
    eave, peak = 20.52, 28.2
    m.box((0, 20.07, 0), (62.6, .9, 36.6), tile)
    for sign in (-1, 1):
        x, z = sign * 31.3, sign * 18.3
        end = [(x, eave, 18.3), (x, eave, -18.3), (x, peak, 0)]
        m.face(end if sign > 0 else end[::-1], lime)
        for i in range(6):
            a, b = i / 6, (i + 1) / 6
            plane = [(v, eave + (peak - eave) * t, z * (1 - t))
                     for v, t in ((-31.3, a), (31.3, a), (31.3, b), (-31.3, b))]
            m.face(plane if sign > 0 else plane[::-1], '#546678' if i % 2 else '#4a5c6c')
        # Both coping courses sit above the higher edge of their roof segment.
        for width, base, top in ((24, 19.73, 26.27), (12, 26.48, 29.49)):
            m.box((sign * 30.67, (base + top) / 2, 0), (1.95, top - base, width), lime)
            m.box((sign * 30.67, top + .06, 0), (2.4, .6, width + 1), tile)
    m.box((0, peak + .12, 0), (64.4, .95, 1.34), tile)
    m.box((0, 4.33, 15.5), (9.6, 8.66, 1.08), wood)
    for x in (-2, 2):
        _pane(m, 0, x, 4.3, 3.6, 7.9, 16.12, '#533931')
        _pane(m, 0, x, 6.1, 2.8, 2.94, 16.19, 'warm:#ffce87')
    _hip(m, (0, 16.35), 7.4, 2.58, 9.15, 2.25, (tile, '#596976', '#475964'))


def _shop(m):
    # Street-facing retail bays, individual signs and deep awnings under a hipped roof.
    glass = _glass(211)
    frame = '#4b4a45'
    m.box((0, 15, 0), (60, 30, 30), '#d6b394')
    m.box((0, 5, 0), (60.28, 10, 30.24), '#907666')
    m.box((0, 10.24, 0), (61, .9, 31.6), '#f5dfbc')
    m.box((0, 20.03, 0), (60.64, .68, 30.87), '#edd7ba')
    for side in range(4):
        front = side in (0, 2)
        depth = 15 if front else 30
        for x in ((-25, -15, -5, 5, 15, 25) if front else (-9, 0, 9)):
            for floor in range(1 if side == 0 else 0, 3):
                y = 10 * floor + 5.25
                _pane(m, side, x, y, 7.25, 6.05, depth + .2, frame)
                _pane(m, side, x, y, 6.34, 5.35, depth + .28, glass())
                if front:
                    _pane(m, side, x, y, .4, 5.5, depth + .35, frame)
    for x, color in ((-19.65, '#ad583c'), (0, '#336e70'), (19.65, '#af7944')):
        _pane(m, 0, x, 3.8, 18.3, 7.6, 15.2, frame)
        for dx in (-5.8, 0, 5.8):
            _pane(m, 0, x + dx, 3.64, 5.34, 7.2 if not dx else 6.1, 15.29,
                  'warm:#ffce87' if dx else 'window:#84aac4')
        _pane(m, 0, x, 8.72, 18.4, 1.95, 15.23, color)
        _pane(m, 0, x, 8.84, 8.35, .37, 15.31, 'lit:#ffd299')
        # Solid front and side returns keep the awning visible from the sides.
        m.box((x, 7.36, 16.85), (18.56, .77, 3.9), color)
        _pane(m, 0, x, 7.12, 18.52, .21, 18.84, '#edddbc')
    _hip(m, (0, 0), 32.2, 17.26, 30.5, 7.87, ('#553f3d', '#8e5746', '#a06752'))
    m.box((-18, 35.1, -7.2), (3.35, 6.01, 3.36), '#b58263')
    m.box((-18, 38.1, -7.2), (4.25, .87, 4.25), '#665457')


def _lobby(m, depth):
    """Flush accessible entrance below a projecting rain canopy."""
    m.box((0, 4.1, depth + .23), (10.9, 8.2, .85), '#364e59')
    for x in (-2.2, 2.2):
        _pane(m, 0, x, 3.89, 4.05, 7.78, depth + .73, 'warm:#ffce87')
    m.box((0, 8.52, depth + 1.18), (14.1, .88, 3.38), '#c4c7bb')
    _pane(m, 0, 0, 8.41, 13.95, .33, depth + 2.92, 'lit:#ffd299')


def _balcony(m, x, level):
    """Return both ends of the balustrade to the wall, with a continuous coping."""
    m.box((x, level, 16.04), (11.08, .9, 4.24), '#e2d9c5')
    outer = [(-5.52, 14), (-5.52, 18.13), (5.52, 18.13), (5.52, 14)]
    inner = [(-5.19, 14), (-5.19, 17.8), (5.19, 17.8), (5.19, 14)]
    foot, top = level + .45, level + 2.66
    for i in range(3):
        a, b, c, d = outer[i], outer[i + 1], inner[i + 1], inner[i]
        for p, q in ((a, b), (c, d)):
            m.face([(x + u, h, z) for (u, z), h in ((p, foot), (q, foot), (q, top), (p, top))],
                   '#648589')
        m.face([(x + u, top, z) for u, z in (a, b, c, d)], '#e9ddc3')
    _pane(m, 0, x, level + 2.53, 11.04, .26, 18.21, '#e9ddc3')


def _residence(m):
    # Five-storey apartment row. The setback allows projecting balconies inside the plot.
    glass = _glass(83)
    m.box((0, 25, 0), (60, 50, 28), '#c6bda9')
    m.box((0, 4.99, 0), (60.6, 9.98, 28.33), '#827e73')
    for side in range(4):
        front = side in (0, 2)
        depth = 14 if front else 30
        for x in ((-24, -13.1, 0, 13.1, 24) if front else (-7, 7)):
            if front and abs(x) == 13.1:
                _pane(m, side, x, 30, 10.2, 40, 14.08, '#99705a')
            for floor in range(5):
                if not side and x == 0 and floor == 0:
                    continue
                balcony = side == 0 and abs(x) == 13.1 and floor > 0
                y = floor * 10 + (4.75 if balcony else 5.54)
                w, h = (8.9, 7.92) if balcony else (6.35, 5.58)
                face = depth + (.4 if not floor else .17)
                _pane(m, side, x, y, w, h, face, glass())
                if front:
                    _pane(m, side, x, y, .42, h, face + .08, '#525e60')
                if balcony:
                    _balcony(m, x, floor * 10 + .83)
    _lobby(m, 14)
    m.box((0, 50.5, 0), (61.9, 1.5, 29.9), '#e4ded3')
    m.box((0, 51.21, 0), (58.6, .42, 26.65), '#637480')
    m.box((1.5, 54.12, -2), (12.53, 5.7, 11.1), '#b3afa2')
    m.box((1.5, 57.2, -2), (13.76, .9, 12.25), '#526172')
    for x in (-18, 18):
        m.box((x, 51.85, 1.19), (13.75, 1.13, 14.9), '#38576c')
        for z in (-2.28, 1.25, 4.8):
            m.face([(x + a, 52.46, z + b)
                    for a, b in ((-6.84, -.14), (-6.84, .14), (6.84, .14), (6.84, -.14))], '#9bafb5')


def _tower(m):
    # Modern corner tower. Two projecting stone cores divide the window bands.
    glass = _glass(47)
    m.box((0, 45, 0), (59.2, 90, 31.1), '#9eb2bd')
    m.box((0, 5.3, 0), (60.7, 10.6, 31.82), '#506472')
    for side in (0, 2):
        m.box((0, 45.3, (1 if not side else -1) * 15.67), (11.9, 90.6, 1.5), '#4c606e')
        for x in (-27.2, -6.34, 6.34, 27.2):
            m.box((x, 50.45, (1 if not side else -1) * 15.66), (1.09, 80.06, 2.22), '#e6dec9')
        for floor in range(9):
            y = floor * 10 + 5.6
            if floor or side:
                _pane(m, side, 0, y, 6.92, 7.13, 16.5, glass())
            for x in (-21.58, -11.85, 11.85, 21.58):
                _pane(m, side, x, y, 8.56, 6.1, 15.66 if floor else 16.03, glass())
        for y in (10.53, 40.53, 70.53):
            m.box((0, y, (1 if not side else -1) * 15.7), (60.96, .78, 2.33), '#c5cfd0')
    for side in (1, 3):
        for x in (-8.65, 8.65):
            _pane(m, side, x, 50.3, 7.64, 79.4, 29.74, '#667d91')
            for floor in range(9):
                _pane(m, side, x, floor * 10 + 5.65, 6.41, 6.3, 29.84 if floor else 30.45, glass())
    _lobby(m, 15.97)
    m.box((0, 90.75, 0), (61.89, 1.83, 33.87), '#e4dfd4')
    m.box((0, 91.71, 0), (58.6, .43, 30.55), '#546777')
    m.box((0, 95.9, -2.65), (18.35, 8.43, 13.87), '#9ca9aa')
    m.box((0, 100.42, -2.65), (19.98, .87, 15.21), '#4c5b69')
    for x in (-17.65, 17.65):
        m.box((x, 93.65, -2.65), (7.45, 3.95, 13.64), '#b3bfc3')
        for z in (-5.65, .35):
            m.box((x, 95.7, z), (5.25, .4, 4.45), '#435c68')


def build_homes(make):
    """Generate one origin-centred mesh per prototype for shared instancing."""
    for name, build in (('courtyard', _courtyard), ('shop', _shop),
                        ('residence', _residence), ('tower', _tower)):
        build(make(name))
