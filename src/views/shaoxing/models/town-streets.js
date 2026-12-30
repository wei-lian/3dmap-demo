const ink = 0x353d43, wood = 0x604332, umber = 0x422d26, bronze = 0xe5b568
const plaster = [0xf7f4e8, 0xf3ebdb, 0xe8e5d5, 0xf2f2ed]
const tile = [0x44515a, 0x3a444d, 0x4d5154, 0x4d575a]
const { PI } = Math

// Drawn as strokes so the wooden shop signs can travel with a mesh export.
const glyphs = {
  '茶': '01 91|30 32|60 62|14 52 94|25 85|54 59|37 18|77 98',
  '酒': '01 12|04 15|08 17|30 90|50 53 45|70 75 85|32 92 99 39 32|37 97',
  '仁': '30 04|22 29|51 81|37 97',
  '昌': '20 80 84 24 20|22 82|15 95 99 19 15|17 97',
  '酱': '01 12|30 34|03 22|60 42|51 91 74 54|62 83|05 95|46 47 38|66 67 87|16 96 99 19 16|18 98',
  '园': '00 90 99 09 00|22 72|14 84|34 36 27|54 57 77 76',
  '水': '50 59 48|13 33 26 07|52 76 98|92 65',
  '阁': '10 21|02 09|30 90 99 89|41 23|32 72 55 25|33 65 85|36 66 68 38 36',
  '桥': '20 29|03 43|22 06|24 36|80 41|43 93|61 54 45|63 95|55 57 49|85 89'
}


export function oldStreets(workshop, finish = null) {
  const { box, profile, face, solid, beam, turn, pick, place, random } = workshop
  function plaque(text, x, y, z, size) {
    const w = text.length * size
    box(x, y - size * .61, z, w + .38, size * 1.22, .1, bronze)
    box(x, y - size * .55, z + .06, w + .3, size * 1.1, .05, 0x302b26)
    if (finish) {
      workshop.inscribe(text, x, y, z + .085, w + .11, size)
      return
    }
    Array.from(text).forEach((ch, i) => {
      for (const line of glyphs[ch].split('|')) {
        let last
        for (const [a, b] of line.split(' ')) {
          const p = [x - w / 2 + (i + .14 + a * .08) * size, y + (.36 - b * .08) * size, z + .093]
          if (last) beam(last, p, .025, size * .064, bronze)
          last = p
        }
      }
    })
  }
  function lantern(x, y, z, large = false) {
    const r = large ? .38 : .26
    box(x, y - r, z, .035, r, .035, umber)
    turn(x, y - r * 2.8, z, [[0, r * .54], [r * .48, r], [r * 1.53, r], [r * 2, r * .54]], 8, 0xcf3422)
    for (const k of [.88, 2.92]) turn(x, y - r * k, z, [[0, r * .56], [.07, r * .56]], 8, bronze)
    box(x, y - r * 3.6, z, .08, r * .7, .08, 0xc94022)
  }

  // Clay tiles curve down from the ridge. The outermost corner lifts with the
  // eave. Both halves have a soffit and a solid ridge with raised end pieces.
  function roof(y, w, d, rise, upturn = .13, detailed = true) {
    const color = pick(tile), hw = w / 2, hd = d / 2
    const point = (x, k, lift = 0) => [
      x, y + rise * (1 - k) ** 1.55 + upturn * (Math.abs(x) / hw) ** 6 * (.6 + k) + lift, k * hd
    ]
    for (const side of [0, PI]) place(0, 0, 0, side, () => {
      const segments = [-hw, -hw * .8, 0, hw * .8, hw]
      for (let i = 1; i < segments.length; i++) {
        const a = segments[i - 1], b = segments[i]
        for (let j = 0; j < 4; j++) {
          const lo = j / 4, hi = (j + 1) / 4
          const strip = h => [point(a, hi, h), point(b, hi, h), point(b, lo, h), point(a, lo, h)]
          if (!finish) solid(strip(0), strip(-.17), color, ink)
          else {
            // Continuous roof shell. Only the outer perimeter needs fascia.
            const top = strip(0), underside = strip(-.17)
            face(top, color)
            face([...underside].reverse(), ink)
            if (j === 3) face([top[0], underside[0], underside[1], top[1]], ink)
            if (i === segments.length - 1) face([top[1], underside[1], underside[2], top[2]], ink)
            if (i === 1) face([top[3], underside[3], underside[0], top[0]], ink)
          }
        }
        beam(point(a, 1, -.1), point(b, 1, -.1), .1, .21, ink)
        beam([a, y + rise + .06, 0], [b, y + rise + .06, 0], .32, .24, ink)
      }
      // Narrow courses sit on the interpolated roof panes, not a flat texture.
      if (detailed) for (let x = -hw + .15; x < hw; x += .32) {
        const i = segments.findIndex(value => value > x)
        const a = segments[i - 1], b = segments[i]
        const knot = (k, offset) => [
          x + offset, point(a, k)[1] + (point(b, k)[1] - point(a, k)[1]) * (x - a) / (b - a) + .021, k * hd
        ]
        for (let j = 0; j < 4; j++) {
          const lo = j / 4, hi = (j + 1) / 4
          face([knot(hi, -.05), knot(hi, .05), knot(lo, .05), knot(lo, -.05)], pick([0x53606b, 0x64707a, 0x343b42]))
        }
      }
      beam([hw - .68, y + rise + .13, 0], [hw + .1, y + rise + .25 + upturn, 0], .28, .22, ink)
    })
  }

  function windowBay(x, y, z, w, h, door = false, simple = false) {
    box(x, y, z, w, h, .13, umber)
    box(x, y + .13, z + .073, w - .27, h - .26, .05, door ? wood : pick([0x405052, 0x859494, 0x435251]))
    const bars = simple ? 3 : 7
    for (let j = 1; j <= bars; j++) {
      const bx = x + w * (j / (bars + 1) - .5)
      box(bx, y + .06, z + .12, j === (bars + 1) / 2 ? .115 : .048, h - .12, .06, umber)
    }
    for (const k of (simple ? [.55] : [.23, .77])) box(x, y + k * h, z + .11, w, .061, .09, wood)
    box(x, y - .1, z, w + .25, .1, .36, wood)
    if (door) for (const sign of [-1, 1]) box(x + sign * .15, y + .98, z + .157, .06, .22, .05, bronze)
  }

  function house(w, d, floors, mode = 'home', gable = false, facade, variant = 0) {
    const h = floors * 3.24 + random() * .48 + .21, r = d * (.17 + random() * .048)
    const front = d / 2, wall = facade ?? pick(plaster), full = mode !== 'lane'
    box(0, 0, 0, w + .16, .51, d + .16, 0x7d7d74)
    box(0, .48, 0, w, h - .48, d, wall)
    for (const angle of [0, PI]) place(0, 0, 0, angle, () => {
      const visible = angle === 0 && full
      const shop = visible && mode === 'shop'
      if (shop) {
        box(0, .26, front, w, 2.79, .14, wood)
        box(0, .01, front + .37, w + .1, .22, .86, 0xacaa9e)
      }
      const bays = visible && w > 7 ? 3 : 2
      for (let i = 0; i < bays; i++) {
        const x = (i - (bays - 1) / 2) * w / bays
        const door = i === Math.floor(bays / 2)
        windowBay(x, door ? .21 : .97, front + .08, Math.min(2.2, w / bays * .71), door ? 2.36 : 1.43, door, !visible)
        if (door && !shop) box(x, .01, front + .37, 2.43, finish ? .19 : .2, .86, 0xacaa9e)
        if (floors > 1) windowBay(x, 4.11, front, Math.min(2.25, w / bays * .74), 1.52, false, !visible)
      }
      box(0, h - .24, front + .04, w, .27, .26, wood)
      if (floors > 1 && full) {
        box(0, 3.06, front + .08, w, .25, .42, wood)
        if (visible) {
          for (let i = 0; i <= bays; i++) {
            const x = (i / bays - .5) * (w - .22)
            box(x, 3.25, front + .07, .14, h - 3.25, .18, wood)
          }
          // Drip tiles over the shopfront or a small projecting balcony.
          if (mode !== 'market') {
            const hood = dy => [[-w/2, 3.1+dy, front+.94], [w/2, 3.1+dy, front+.94],
              [w/2, 3.53+dy, front], [-w/2, 3.53+dy, front]]
            solid(hood(0), hood(-.12), ink)
          }
        }
      }
      if (shop) {
        const title = pick(['茶', '酒'])
        plaque(finish ? ['茶肆', '黄酒铺', '绸布庄'][variant % 3] : title, 0, 2.76, front + .4, .48)
        if (finish) box(0, 2.6, front + .22, 1.1, .32, .44, wood)
        for (const s of [-1, 1]) lantern(s * (w / 2 - .69), 3.11, front + .53)
      }
      if (finish && visible) place(0, 0, front, 0, () => finish.facade(w, mode, variant, floors))
    })
    for (const s of [-1, 1]) place(s * w / 2, 0, 0, s * PI / 2, () => {
      for (let k = -4; k < 4; k++) {
        const start = k * front / 4, end = (k + 1) * front / 4
        const edge = x => h + r * (1 - Math.abs(x) / (front + .68)) ** 1.55 - .05
        profile([[start, h - .18], [end, h - .18], [end, edge(end)], [start, edge(start)]], -.12, .16, wall)
      }
      if (gable) {
        // Stepped firebreak wall with individual cap tiles.
        for (let i = -2; i <= 2; i++) {
          const span = (d + 1.54) / 5
          const level = h + r + .6 - Math.abs(i) * r * .34
          box(i * span, h - .47, 0, span, level - h + .47, .29, wall)
          box(i * span, level, 0, span + .18, .15, .48, ink)
          box(i * span, level + .14, 0, span + .24, .065, .33, 0x585b59)
        }
      }
      windowBay(0, h - 2.19, 0, 1.33, 1.32, false, true)
    })
    roof(h, w + (gable ? .18 : .81), d + 1.36, r, .14, full)
  }

  function market(x, width, sellMeat, sign, residence = false, wharves = []) {
    const half = width / 2
    place(x, 0, 0, 0, () => {
      // The covered street stands on stone footings at the river edge.
      box(0, 2.86, 2.96, width, .24, .22, wood)
      box(0, 3.38, .13, width, .22, .19, wood)
      const over = h => [[-half, 2.98 + h, 3.54], [half, 2.98 + h, 3.54], [half, 3.79 + h, 0], [-half, 3.79 + h, 0]]
      solid(over(0), over(-.14), 0x43505a, ink)
      for (let tx = -half + .16; tx < half; tx += .32) {
        if (!finish) beam([tx, 3.8, 0], [tx, 2.99, 3.54], .052, .05, 0x616b71)
        else face([[tx-.033, 3, 3.54], [tx+.033, 3, 3.54], [tx+.033, 3.81, 0], [tx-.033, 3.81, 0]], 0x616b71)
      }
      for (const k of [-.47, 0, .47]) {
        const tx = width * k
        box(tx, 0, 2.96, .32, .4, .32, 0x8f8777)
        box(tx, .4, 2.96, .19, 2.62, .19, wood)
        beam([tx, 2.92, 3.48], [tx, 3.58, 0], .12, .17, wood)
        beam([tx, 2.14, 2.96], [tx, 3.14, 2.14], .17, .14, wood)
      }
      if (!residence) lantern(half * .77, 2.9, 3.19)
      if (residence) {
        for (const side of [-1, 1]) {
          let left = side < 0 ? -.47 * width : 0, right = left + .47 * width
          for (const x of wharves) {
            if (x < (left + right) / 2) left = Math.max(left, x + 1.41)
            else right = Math.min(right, x - 1.41)
          }
          if (right - left < .35) continue
          const tx = (left + right) / 2
          for (const h of [.17, .92]) box(tx, h, 2.96, right - left, .083, .095, wood)
          for (let px = left + .32; px < right - .2; px += .42) box(px, .22, 2.96, .058, .71, .059, wood)
          for (const px of [left, right]) if (Math.abs(px) > .1 && Math.abs(px) < .46 * width)
            box(px, 0, 2.96, .092, .99, .092, wood)
        }
      }
      if (sign) {
        plaque(sign, width * .25, 2.54, 3.12, .54)
        box(width * .25, 2.81, 3.04, .56, .19, .14, wood)
      }
      if (!sellMeat) return
      box(-width * .23, 2.34, 3.16, half, .058, .066, bronze)
      for (const px of [-.46, -.03]) box(width * px, 2.35, 3.16, .034, .58, .034, wood)
      for (let j = 0; j < 13; j++) {
        const tx = -width * .43 + j * half * .065
        const n = pick([3, 4, 5])
        const c = pick([0x8e3822, 0xc3431e, 0xb14a29])
        box(tx, 2.34 - n * .215, 3.16, .018, n * .215, .015, bronze)
        for (let k = 0; k < n; k++) {
          turn(tx, 2.12 - k * .215, 3.16, [[0, .033], [.054, .072], [.158, .072], [.203, .036]], 5, c)
        }
      }
      box(-width * .23, .01, 3.13, half - .42, .78, .75, wood)
      box(-width * .23, .79, 3.13, half - .27, .08, .84, 0xa47650)
      for (let j = 0; j < 5; j++) {
        const tx = -width * .39 + .59 * j
        turn(tx, .87, 3.08, [[0, .13], [.19, .22], [.29, .12]], 7, 0x512c20)
        box(tx, 1.15, 3.08, .31, .064, .31, 0xc93820)
      }
      finish?.counter(width)
    })
  }
  return { house, market, roof, windowBay, plaque, lantern }
}
