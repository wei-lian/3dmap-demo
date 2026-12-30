const { cos, sin, PI } = Math
const dark = 0x402c22, old = 0x634231, gold = 0xcd9b52, iron = 0x3d4240

// Keep ornament independent of the floor-plan RNG. All inlays are fixed to
// their backing, so the same details remain visible on a walk or a turntable.
export function townFinish(w) {
  const { box, face, beam, place, turn, inscribe } = w
  function panel(x, y, z, width, height, color) {
    const a = x - width / 2, b = x + width / 2
    face([[a, y, z], [b, y, z], [b, y + height, z], [a, y + height, z]], color)
  }
  function carving(x, y, z, radius, color, count = 8) {
    const loop = Array.from({ length: count }, (_, i) => [
      x + radius * cos(i * 2 * PI / count), y + radius * sin(i * 2 * PI / count), z
    ])
    face(loop, color)
  }

  // Double timber door with inset panels, bronze bosses and loose ring knockers.
  function doors(width) {
    for (const s of [-1, 1]) {
      const x = s * width * .245
      for (const [y, h] of [[.27, .5], [.85, .99]]) {
        panel(x, y, .242, width * .461, h, 0x774f35)
        panel(x, y + .054, .245, width * .405, h - .108, dark)
        panel(x, y + .084, .248, width * .376, h - .168, old)
        for (const m of [-1, 1]) panel(x + m * width * .112, y + .084, .251, .009, h - .168, 0x79523c)
      }
      carving(s * .219, 1.36, .256, .107, iron)
      carving(s * .219, 1.36, .26, .068, gold)
      carving(s * .219, 1.36, .263, .034, 0x6c4818)
      for (let i = 0; i < 10; i++) {
        const knot = k => [s * .219 + .069 * cos(k * PI * .2), 1.28 + .083 * sin(k * PI * .2), .277]
        beam(knot(i), knot(i+1), .018, .017, gold)
      }
      for (const y of [.39, 1.69, 2.42]) {
        panel(s * width * .44, y, .253, .184, .065, iron)
        carving(s * width * .42, y + .032, .256, .021, gold)
      }
    }
  }
  function flowerPot(x, y, z, variant) {
    const ceramic = variant ? 0x3b6466 : 0x89513c
    turn(x, y, z, [[0, .161], [.25, .238], [.28, .26], [.35, .26]], 7, ceramic)
    turn(x, y + .345, z, [[0, .224], [.02, .224]], 7, 0x59392e)
    for (let j = 0; j < 14; j++) {
      const a = j * 2.4, radius = .25 + j % 4 * .064
      const px = x + cos(a) * radius, pz = z + sin(a) * radius, peak = y + .42 + j % 5 * .07
      const leaf = [[x, y + .33, z], [px - sin(a) * .07, peak, pz + cos(a) * .07],
        [px + cos(a) * .11, peak + .13, pz + sin(a) * .11], [px + sin(a) * .07, peak, pz - cos(a) * .07]]
      face(leaf, [0x5d854b, 0x306548, 0x77994c][j%3])
      face([...leaf].reverse(), 0x355c36)
      if (j % 4 === 0) turn(px, peak, pz, [[0,.06],[.083,.073]], 5, variant ? 0xdb6649 : 0xe8c572)
    }
  }
  function fabrics(x) {
    // Folded bolts of dyed cloth hanging from the projecting rack.
    place(x, .23, 1.03, 0, () => {
      for (const s of [-1, 1]) {
        box(s * 1.05, -.22, 0, .074, 2.18, .081, dark)
        box(s * 1.05, -.22, 0, .14, .13, .51, dark)
      }
      box(0, 1.88, 0, 2.28, .084, .1, dark)
      for (const [j, dye] of [0x244359, 0xaf3e2f, 0x568787, 0xc49b54].entries()) {
        const tx = -.75 + .5 * j, y = .42 + .09 * (j % 3)
        box(tx, y, 0, .445, 1.95 - y, .138, dye)
        for (const k of [.035, .081, .25, 1.31]) panel(tx, y + k, .072, .435, .015, 0xf6e3ba)
        for (const k of [-.12, 0, .12]) {
          const px = tx + k
          face([[px, y+.1, .073],[px+.051, y+.166, .073],[px, y+.23, .073],[px-.051, y+.166, .073]], 0xe6d7aa)
        }
      }
    })
  }
  function teaBench(x) {
    place(x, .23, 1.04, 0, () => {
      for (const s of [-1, 1]) {
        box(.72 * s, -.222, 0, .145, .93, .53, dark)
        box(s * .79, -.222, .68, .48, .424, .38, old)
        box(s * .79, .202, .68, .52, .062, .44, 0x996948)
      }
      box(0, .701, 0, 1.91, .113, .79, old)
      turn(0, .814, 0, [[0,.129],[.12,.19],[.205,.13],[.248,.059]], 8, 0x9e5533)
      beam([.093, .89, 0],[.259, 1.03, 0],.057,.081,0x9e5533)
      for (const s of [-1,1]) {
        turn(s*.5, .814, .11, [[0,.11],[.034,.116],[.045,.071],[.132,.095]], 8, 0xe9eedb)
        turn(s*.5, .945, .11, [[0,.076],[.004,.076]], 8, 0xa87436)
      }
    })
  }

  function facade(wide, mode, variant, floors) {
    const shop = mode === 'shop', street = mode === 'market'
    const bay = wide / 3
    doors(Math.min(2.2, bay * .71))
    for (const s of [-1, 1]) {
      const x = s * bay
      // Wooden fanlight fretwork. Leave lower panes clear of the bamboo shade.
      for (let i = -3; i <= 3; i++) {
        const tx = x + i * Math.min(2.2, bay * .71) / 8
        const extent = .071
        face([[tx, 2.054, .24], [tx + extent, 2.154, .24], [tx, 2.25, .24], [tx - extent, 2.154, .24]], old)
        carving(tx, 2.155, .246, .015, gold, 5)
      }
      if ((variant & 1) && s > 0 && !shop) {
        box(x, 2.47, .32, 2.32, .088, .084, old)
        for (let i = 0; i < 13; i++)
          panel(x, 2.42 - i * .059, .317, 2.23, .054, [0xb69059, 0xb38951, 0xcbab74][i%3])
        for (const m of [-1,1]) panel(x + m * .83, 1.701, .321, .014, .74, dark)
      }
      if (!shop) {
        for (let row = 0; row < 2; row++) {
          const span = (wide / 2 - 1.22) / 4
          for (let i = 0; i < 4; i++) panel(s * (1.22 + span * (i+.5)), .02 + row * .24, .087,
            span - .021, .221, [0x85837c, 0x72756c, 0x797a74][(i + row + variant) % 3])
        }
      }
    }
    if (floors > 1 && !street) {
      for (let i = -3; i <= 3; i++) {
        const tx = wide * i / 7
        beam([tx, 2.994, .9], [tx, 3.395, .03], .092, .089, dark)
      }
    }
    if (shop) {
      // A hanging wine flag and two one-sided exterior displays per street.
      if (variant % 3 === 2) fabrics(-bay)
      if (variant % 3 === 0) teaBench(bay)
      if (variant % 3 === 1) {
        place(bay, 0, 0, PI/2, () => {
          box(-.73, 3, 0, 1.56, .082, .082, dark)
          box(-1, 1.69, 0, .89, 1.29, .052, 0x9a3326)
          for (const y of [1.79,2.86]) box(-1,y,0,.89,.024,.063,gold)
          inscribe('酒', -1, 2.34, .03, .75, .86)
          place(-1, 0, 0, PI, () => inscribe('酒', 0, 2.34, .03, .75, .86))
        })
      }
      flowerPot(-wide/2 + .53, .23, .44, variant % 2)
    } else if (!street) flowerPot(-bay, .012, .56, variant % 2)
  }

  function counter(width) {
    const x = -width * .23
    for (const y of [.08, .65]) box(x, y, 3.521, width * .5 - .39, .055, .041, 0x845637)
    for (let i = -3; i <= 3; i++) panel(x + i * .55, .14, 3.512, .034, .51, dark)
    box(x, .198, 3.54, 1.45, .4, .081, dark)
    inscribe('安昌腊味', x, .399, 3.581, 1.27, .337)
    for (let i = 0; i < 5; i++) {
      const tx = -width * .39 + .59 * i
      face([[tx, .926, 3.308], [tx + .082, 1.023, 3.308], [tx, 1.12, 3.308], [tx - .082, 1.023, 3.308]], 0xc43728)
      carving(tx, 1.023, 3.31, .028, gold)
    }
  }
  return { facade, counter, flowerPot, panel }
}
