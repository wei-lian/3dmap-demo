"""Articulated student meshes, in map units (+X forward, +Y up, +Z right).

Each joint contains closed solids in its local frame. The same pivots serve
the editable Blender hierarchy and the map's two-link walking IK.
"""
from math import copysign, cos, hypot, pi, sin


# Jacket, trim, shirt, trousers, shoes, bag, bag trim, skin, hair, highlights.
OUTFITS = (
    ('#cf5638', '#952f25', '#ffedd0', '#374357', '#95372d', '#35485c',
     '#66818b', '#dda37c', '#2c2527', '#4b3731'),
    ('#ecb749', '#bd7926', '#fff5df', '#456581', '#a16339', '#884d33',
     '#c88b51', '#efb994', '#412b29', '#633f33'),
    ('#17837c', '#0d4a50', '#eef2df', '#384150', '#23425f', '#253b58',
     '#50899b', '#d19570', '#231e24', '#40323b'),
)


def pose(style):
    """Bind transforms, before the map applies its per-person uniform scale."""
    joints = {
        'pelvis': (None, (0, 4.7, 0)),
        'torso': ('pelvis', (0, .22, 0)),
        'head': ('torso', (.12, 3.35, 0)),
    }
    for side, suffix in ((-1, 'L'), (1, 'R')):
        joints.update({
            'arm' + suffix: ('torso', (0, 2.17, side * 1.01)),
            'forearm' + suffix: ('arm' + suffix, (0, -1.46, 0)),
            'thigh' + suffix: ('pelvis', (0, 0, side * .445)),
            'shin' + suffix: ('thigh' + suffix, (0, -2.15, 0)),
            'shoe' + suffix: ('shin' + suffix, (0, -2.15, 0)),
        })
    return joints


def _bridge(mesh, rings, colors):
    """Join corresponding cross sections and close both ends with outward faces."""
    n = len(rings[0])
    for level, (lo, hi) in enumerate(zip(rings, rings[1:])):
        color = colors[level] if isinstance(colors, tuple) else colors
        for i in range(n):
            j = (i + 1) % n
            mesh.face([lo[i], hi[i], hi[j], lo[j]], color)
    bottom, top = rings[0], rings[-1]
    for i in range(1, n - 1):
        mesh.face([bottom[0], bottom[i], bottom[i + 1]], colors[0] if isinstance(colors, tuple) else colors)
        mesh.face([top[0], top[i + 1], top[i]], colors[-1] if isinstance(colors, tuple) else colors)


def _loft(mesh, colors, rows, n=10, shape=1):
    """Rows are (height, fore/aft centre, lateral centre, depth radius, width radius)."""
    def curve(value):
        return copysign(abs(value) ** shape, value)

    profile = [(curve(cos(2 * pi * i / n)), curve(sin(2 * pi * i / n))) for i in range(n)]
    _bridge(mesh, [[(x + dx * d, y, z + dz * w) for dx, dz in profile]
                   for y, x, z, d, w in rows], colors)


def _strap(mesh, color, path, thickness, width):
    """Run a flat, rounded webbing strap from the pack over a shoulder to the flank."""
    rings = []
    for i, (x, y, z) in enumerate(path):
        x1, y1, _ = path[max(0, i - 1)]
        x2, y2, _ = path[min(i + 1, len(path) - 1)]
        dx, dy = x2 - x1, y2 - y1
        scale = thickness / hypot(dx, dy)
        rings.append([(x + dy * scale * a, y - dx * scale * a, z + width * b)
                      for a, b in ((1, 0), (.65, 1), (-.65, 1), (-1, 0), (-.65, -1), (.65, -1))])
    _bridge(mesh, rings, color)


def _jacket(mesh, style):
    coat, rib, shirt, _, _, bag, trim, skin, _, _ = OUTFITS[style]
    bottom = (-.27, -.32, -.22)[style]
    # Waist ribbing and shoulder slope are part of the same garment shell.
    _loft(mesh, (rib, shirt if style == 2 else rib, coat, coat, coat, coat, coat, coat, coat), [
        (bottom, -.018, 0, .56, .81), (bottom + .07, -.018, 0, .565, .82),
        (bottom + .13, -.018, 0, .57, .83), (.02, -.025, 0, .60, .88),
        (.69, -.012, 0, .545, .774), (1.38, -.024, 0, .58, .835),
        (1.93, -.022, 0, .607, .923), (2.23, -.035, 0, .54, 1.00),
        (2.365, -.015, 0, .464, .83), (2.525, .015, 0, .343, .40),
    ], 16, .88)
    _loft(mesh, skin, [(2.41, .035, 0, .294, .304), (2.71, .051, 0, .262, .244),
                       (3.08, .104, 0, .303, .275)])
    _loft(mesh, (rib, shirt, rib), [(2.436, .022, 0, .43, .53), (2.53, .03, 0, .424, .47),
                                    (2.569, .035, 0, .40, .436), (2.63, .043, 0, .345, .386)], 12)
    # A tapered opening reveals the undershirt according to the style.
    _loft(mesh, shirt, [(1.62 if style == 1 else 1.975, .574, 0, .033, .024),
                        (2.02, .569, 0, .036, .157 if style == 1 else .061),
                        (2.23, .513, 0, .035, .217), (2.395, .454, 0, .055, .31),
                        (2.57, .38, 0, .063, .25)], 8, .55)
    if style == 0:
        # The folded hood clears the shoulder straps and rests on top of the pack.
        _loft(mesh, (rib, coat, coat, rib), [(2.264, -.365, 0, .271, .428),
                                           (2.354, -.33, 0, .372, .525),
                                           (2.494, -.321, 0, .342, .52),
                                           (2.606, -.259, 0, .228, .469),
                                           (2.648, -.227, 0, .147, .319)], 12)
    if style != 1:
        _loft(mesh, rib, [(bottom + .13, .55, 0, .032, .042), (.02, .573, 0, .034, .042),
                          (.69, .533, 0, .036, .044), (1.38, .555, 0, .034, .043),
                          (1.998, .576, 0, .04, .044)], 6)
        if style == 0:
            _loft(mesh, '#f4cc7e', [(1.82, .621, 0, .027, .032), (1.972, .613, 0, .035, .04)], 6)
            for side in (-1, 1):
                _strap(mesh, shirt, [(.583, 1.78, side * .184), (.58, 2.0, side * .201),
                                      (.509, 2.27, side * .257), (.36, 2.503, side * .299)], .018, .019)
        else:
            for h, x in ((.12, .58), (.68, .54), (1.27, .56), (1.83, .581)):
                _loft(mesh, shirt, [(h - .036, x + .026, 0, .028, .036), (h + .036, x + .026, 0, .026, .038)], 6)
    if style != 2:
        for side in (-1, 1):
            _loft(mesh, rib, [(.18, .497, side * .484, .039, .039),
                              (.67, .381, side * .615, .037, .039)], 6)

    # Canvas pack with a separate front pocket, weather flap, clasp, side bottle.
    _loft(mesh, (trim, bag, bag, bag, trim), [
        (.23, -.765, 0, .227, .60), (.37, -.791, 0, .317, .739),
        (.88, -.81, 0, .337, .752), (1.88, -.813, 0, .348, .733),
        (2.18, -.766, 0, .286, .594), (2.275, -.737, 0, .179, .458),
    ], 12, .58)
    _loft(mesh, (bag, bag, trim, bag), [(.402, -1.12, 0, .115, .506),
                                       (.545, -1.142, 0, .148, .627),
                                       (1.19, -1.155, 0, .159, .62),
                                       (1.245, -1.151, 0, .164, .617),
                                       (1.322, -1.139, 0, .123, .589)], 12, .53)
    _loft(mesh, trim, [(1.529, -1.146, 0, .033, .145), (1.71, -1.146, 0, .038, .145)], 8, .43)
    _loft(mesh, shirt, [(.948, -1.303, 0, .024, .165), (1.028, -1.304, 0, .024, .169)], 8, .55)
    if style == 1:
        for side in (-1, 1):
            _loft(mesh, trim, [(1.041, -1.303, side * .388, .028, .055),
                               (1.342, -1.26, side * .388, .04, .057),
                               (1.472, -1.109, side * .388, .034, .052)], 6)
    if style == 2:
        _loft(mesh, (trim, '#a8dce3', '#dae9ea', '#35595e'), [
            (.52, -.795, .718, .147, .125), (1.006, -.805, .722, .155, .144),
            (1.343, -.805, .721, .144, .125), (1.423, -.805, .72, .077, .083),
            (1.51, -.805, .72, .078, .083)], 8)
    for side in (-1, 1):
        path = [
            (-.696, 1.839, .54), (-.518, 2.222, .593), (-.32, 2.409, .64),
            (-.04, 2.477, .632), (.273, 2.414, .58), (.451, 2.236, .527),
            (.52, 1.901, .47), (.489, 1.344, .461), (.432, .959, .497),
            (.293, .64, .657), (.012, .402, .821), (-.356, .378, .754),
            (-.701, .593, .646),
        ]
        _strap(mesh, bag, [(x, y, side * z) for x, y, z in path], .057, .095)
        _loft(mesh, trim, [(1.023, .477, side * .493, .049, .107),
                           (1.149, .504, side * .472, .054, .109)], 8, .58)


def _head(mesh, style):
    coat, rib, shirt, _, _, bag, trim, skin, hair, glint = OUTFITS[style]
    # Recessed temples, prominent cheekbones, jaw and chin in horizontal sections.
    jaw = (1.00, .865, 1.06)[style]
    _loft(mesh, skin, [(-.554, .204, 0, .176, .152 * jaw), (-.477, .121, 0, .298, .282 * jaw),
                       (-.32, .061, 0, .403, .354 * jaw), (-.151, .015, 0, .468, .419),
                       (.015, .009, 0, .471, .427), (.135, .005, 0, .495, .436),
                       (.332, -.013, 0, .482, .444), (.489, -.043, 0, .372, .354),
                       (.554, -.063, 0, .259, .236)], 16)
    _loft(mesh, skin, [(-.184, .481, 0, .046, .071), (-.133, .497, 0, .08, .078),
                       (.052, .462, 0, .031, .044)], 7)
    _loft(mesh, '#ab594e', [(-.313, .46, 0, .012, .073), (-.293, .461, 0, .022, .127),
                            (-.272, .453, 0, .011, .151)], 8)
    for s in (-1, 1):
        _loft(mesh, skin, [(-.196, -.055, s * .403, .043, .041), (-.117, -.04, s * .423, .086, .067),
                           (.026, -.039, s * .426, .087, .063), (.064, -.058, s * .414, .05, .038)], 7)
        _loft(mesh, hair, [(-.055, .451, s * .169, .021, .026),
                           (-.01, .445, s * .174, .031, .059), (.03, .447, s * .167, .023, .044)], 8)
        _loft(mesh, '#f3ddc2', [(-.007, .473, s * .161, .005, .009),
                                (.012, .471, s * .161, .007, .011)], 6)
        _loft(mesh, hair, [(.077, .448, s * .187, .019, .075), (.091, .446, s * .173, .029, .096),
                           (.111 if style == 1 else .122, .445, s * .183, .019, .064)], 7)

    # Hair hugs the nape. Separate tapered locks frame the temples and forehead.
    _loft(mesh, hair, [(-.371, -.239, 0, .13, .289), (-.266, -.251, 0, .238, .365),
                       (.016, -.197, 0, .354, .462), (.253, -.12, 0, .449, .482),
                       (.434, -.072, 0, .432, .432)], 14)
    _loft(mesh, (hair, hair, hair, glint), [(.171, -.019, 0, .472, .457),
                                            (.283, -.034, 0, .544, .505),
                                            (.482, -.041, 0, .501, .452),
                                            (.625, -.073, 0, .367, .321),
                                            (.682, -.128, 0, .178, .183)], 14)
    for side in (-1, 1):
        _loft(mesh, hair, [(-.125 if style == 1 else .016, .124, side * .417, .053, .024),
                           (.178, .156, side * .391, .168, .088), (.364, .152, side * .365, .203, .086)], 8)
    if style == 0:
        _loft(mesh, hair, [(.13, .396, -.228, .045, .067), (.24, .456, -.138, .109, .174),
                           (.399, .38, .023, .178, .283), (.547, .218, .116, .151, .196)], 9)
    if style == 1:
        for s in (-1, 1):
            _loft(mesh, hair, [(-.341, .143, .383 * s, .026, .027),
                               (-.165, .168, .396 * s, .064, .056),
                               (.091, .231, .364 * s, .121, .087),
                               (.244, .321, .256 * s, .135, .157),
                               (.412, .341, .143 * s, .161, .211),
                               (.593, .187, .087 * s, .102, .13)], 8)
        _loft(mesh, (hair, hair, glint, hair, hair), [
            (-.89, -.806, -.062, .095, .104), (-.69, -.852, -.063, .174, .163),
            (-.242, -.816, -.031, .198, .19), (.158, -.76, 0, .184, .175),
            (.353, -.702, 0, .161, .156), (.421, -.593, 0, .118, .147)], 10)
        _loft(mesh, coat, [(.173, -.543, 0, .112, .14), (.319, -.548, 0, .129, .167),
                           (.41, -.527, 0, .079, .129)], 8)
    if style == 2:
        _loft(mesh, (rib, bag, bag, trim), [(.281, -.018, 0, .602, .534), (.355, -.021, 0, .61, .549),
                                            (.547, -.054, 0, .544, .502), (.713, -.106, 0, .359, .309),
                                            (.751, -.099, 0, .139, .145)], 14)
        _loft(mesh, bag, [(.249, .66, 0, .354, .448), (.289, .635, 0, .431, .461),
                          (.332, .583, 0, .425, .423)], 12, .72)
        _loft(mesh, shirt, [(.405, .57, 0, .026, .091), (.529, .521, 0, .031, .057)], 6)


def _arm(upper, lower, style, side):
    coat, rib, shirt, _, _, _, _, skin, _, _ = OUTFITS[style]
    sleeve = shirt if style == 2 else coat
    _loft(upper, (sleeve, sleeve, rib if style == 2 else sleeve, sleeve, sleeve, sleeve), [
        (-1.576, .023, 0, .21, .208), (-1.42, .007, 0, .277, .274),
        (-.76, -.013, 0, .315, .303), (-.658, -.016, 0, .327, .31),
        (-.204, -.038, -side * .028, .35, .328), (.092, -.045, -side * .058, .342, .325),
        (.202, -.04, -side * .131, .208, .216),
    ], 10)
    _loft(lower, (rib, shirt, rib, sleeve, sleeve, sleeve), [
        (-1.23, .016, 0, .181, .164), (-1.132, .011, 0, .209, .189),
        (-1.08, .008, 0, .209, .194), (-1.032, .002, 0, .227, .204),
        (-.836, 0, 0, .251, .227), (-.083, 0, 0, .286, .261), (.112, 0, 0, .228, .235),
    ], 10)
    _loft(lower, skin, [(-1.933, .015, -side * .032, .124, .084),
                        (-1.806, .018, -side * .01, .179, .122),
                        (-1.524, .019, 0, .19, .134), (-1.337, .008, 0, .134, .113),
                        (-1.174, 0, 0, .149, .118)], 8)
    _loft(lower, skin, [(-1.729, .189, -side * .065, .051, .049), (-1.588, .191, -side * .073, .078, .064),
                        (-1.421, .112, -side * .043, .059, .051)], 6)


def _leg(thigh, shin, shoe, style):
    coat, _, shirt, pants, leather, _, _, _, _, _ = OUTFITS[style]
    _loft(thigh, pants, [(-2.297, .015, 0, .205, .222), (-2.169, .026, 0, .314, .287),
                         (-1.871, .006, 0, .327, .295), (-1.141, .011, 0, .377, .351),
                         (-.468, -.023, 0, .443, .402), (-.095, -.009, 0, .451, .421),
                         (.177, 0, 0, .351, .344)], 10)
    _loft(shin, (shirt, pants, pants, pants, pants, pants, pants), [
        (-2.241, .006, 0, .173, .173), (-1.945, .003, 0, .18, .174),
        (-1.926, .001, 0, .232, .212), (-1.788, 0, 0, .244, .225),
        (-1.71, -.002, 0, .225, .218), (-.759, -.035, 0, .301, .281),
        (-.18, -.004, 0, .311, .285), (.149, .016, 0, .236, .229),
    ], 10)
    # Flat supporting outsole at -0.4. Taper the upper towards the heel and ankle.
    _loft(shoe, ('#30323b', shirt, shirt, leather, leather, leather), [
        (-.4, .271, 0, .571, .252), (-.358, .279, 0, .604, .276),
        (-.279, .282, 0, .609, .284), (-.238, .283, 0, .592, .267),
        (-.133, .243, 0, .572, .258), (.031, .089, 0, .388, .242),
        (.113, .024, 0, .302, .228),
    ], 12, .72)
    _loft(shoe, coat, [(-.193, .296, 0, .089, .268), (-.047, .188, 0, .077, .265)], 8, .57)
    for x, y in ((.582, -.024), (.455, .033), (.339, .08)):
        _loft(shoe, shirt, [(y - .03, x, 0, .028, .14), (y + .012, x - .024, 0, .03, .135)], 6)


def build_people(make):
    """Emit three students. Keep pivots independent of the different outfits."""
    for style in range(len(OUTFITS)):
        joints = {name: make(f'student{style}_{name}') for name in pose(style)}
        pants = OUTFITS[style][3]
        _loft(joints['pelvis'], pants, [(-.361, -.024, 0, .378, .60), (-.133, -.025, 0, .504, .838),
                                        (.171, -.031, 0, .536, .845), (.39, -.022, 0, .465, .743)], 12)
        _jacket(joints['torso'], style)
        _head(joints['head'], style)
        for side, suffix in ((-1, 'L'), (1, 'R')):
            _arm(joints['arm' + suffix], joints['forearm' + suffix], style, side)
            _leg(joints['thigh' + suffix], joints['shin' + suffix], joints['shoe' + suffix], style)
