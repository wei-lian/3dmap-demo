const stone = [0x938c7a, 0xada799, 0x9d9888, 0xb6af9f, 0x8b887c]
const cap = 0xd2cebd, base = 0x8c8a7c, timber = 0x5b3527
const { PI, sin, cos, abs } = Math

export function bridges(workshop, architecture) {
  const { box, profile, place, pick, face, beam } = workshop
  const { lantern, roof, plaque } = architecture
  // Build the vault from longitudinal voussoirs. The visible opening is the
  // inner ellipse, leaving the whole underpass clear all the way through.
  function vault(radius, spring, rise, depth, deck, band, stones = 28) {
    // With an odd number of facets the crown is a horizontal chord.
    const peak = stones % 2 ? cos(PI / (2 * stones)) : 1
    const point = (angle, thickness) => [
      -(radius + thickness) * cos(angle), spring + (rise + thickness) * sin(angle) / peak
    ]
    for (let i = 0; i < stones; i++) {
      const a = PI * i / stones, b = PI * (i + 1) / stones
      const first = point(a, 0), last = point(b, 0)
      const [l] = first, [r] = last
      profile([first, last, [r, deck(r)], [l, deck(l)]], 0, depth(l), pick(stone), depth(r))
      for (const s of [-1, 1]) {
        const frame = [first, last, point(b, band), point(a, band)].map(([x, y]) => [x, y, s * (depth(x) / 2 + .036)])
        face(s > 0 ? frame : frame.reverse(), pick([0xbeb9ab, 0xd0cbbc, 0xafa899]))
      }
    }
  }
  function masonry(left, right, depth, deck) {
    const n = Math.ceil((right - left) / 1.1)
    for (let i = 0; i < n; i++) {
      const a = left + i / n * (right - left), b = left + (i + 1) / n * (right - left)
      const bottom = -.26
      profile([[a, bottom], [b, bottom], [b, deck(b)], [a, deck(a)]], 0, depth(a), base, depth(b))
      for (const s of [-1, 1]) {
        for (let y = bottom; y + .26 < Math.min(deck(a), deck(b)); y += .35) {
          const f = [[a, y, s * (depth(a) / 2 + .012)], [b, y, s * (depth(b) / 2 + .012)],
            [b, y + .33, s * (depth(b) / 2 + .012)], [a, y + .33, s * (depth(a) / 2 + .012)]]
          face(s > 0 ? f : f.reverse(), pick(stone))
        }
      }
    }
  }

  function stairs(start, end, height, bottom, count, width, foot, railLength = 1) {
    const x = t => start + t * (end - start)
    const y = t => height + t * (bottom - height)
    const w = t => width + t * (foot - width)
    for (let i = 0; i < count; i++) {
      const a = i / count, b = (i + 1) / count
      const top = y(b)
      profile([[x(a), top - .39], [x(b), top - .39], [x(b), top], [x(a), top]], 0, w(a) + .09, pick([0xaca89c, 0xc4bfaf, 0xb8b3a5]), w(b) + .09)
    }
    for (const s of [-1, 1]) {
      const side = (t, h) => [x(t), y(t) + h, s * (w(t) / 2 - .14)]
      beam(side(0, -.045), side(1, -.045), .32, .31, base)
      beam(side(0, .27), side(railLength, .27), .19, .54, 0xb2ae9d)
      beam(side(0, .58), side(railLength, .58), .25, .10, cap)
      for (let j = 0; j <= 3; j++) {
        const [px, py, pz] = side(railLength * j / 3, 0)
        box(px, py, pz, .24, .78, .24, 0x9c998c)
        box(px, py + .78, pz, .28, .08, .28, cap)
      }
    }
  }

  function arch({ span, spring, rise, top, crown, width, ends, steps, feet, sides = [1, 1], rail = 1, stones = 28, name }) {
    const r = span / 2, half = crown / 2
    function ratio(x) {
      return Math.max(0, (abs(x) - half) / (ends[Number(x > 0)] - half))
    }
    const section = x => width + (feet[Number(x > 0)] - width) * ratio(x)
    const deck = x => top - .24 + (sides[Number(x > 0)] - top) * ratio(x)
    vault(r, spring, rise, section, deck, .34, stones)
    masonry(-ends[0], -r, section, deck)
    masonry(r, ends[1], section, deck)
    for (const s of [-1, 1]) {
      const k = Number(s > 0)
      place(0, 0, 0, s > 0 ? 0 : PI, () => stairs(half, ends[k], top, sides[k], steps[k], width, feet[k], rail))
      box(0, top, s * (width / 2 - .14), crown, .54, .2, 0xaaa693)
      box(0, top + .54, s * (width / 2 - .14), crown, .08, .26, cap)
      if (name) place(0, top + .27, s * (width / 2 - .028), s > 0 ? 0 : PI, () => {
        box(0, -.21, 0, 1.47, .42, .046, 0x827d71)
        box(0, -.184, .024, 1.41, .368, .018, 0x544e46)
        workshop.inscribe(name, 0, 0, .033, 1.24, .324)
      })
      for (const end of [-1, 1]) {
        box(end * half, top - .62, s * width / 2, .23, .24, .4, base)
      }
    }
    for (let i = 0; i < 5; i++) box((i - 2) * crown / 5, top - .31, 0, crown / 5, .31, width + .016, pick(stone))
  }

  // 陈树尧《明代古桥融光桥》《同治二年永丰桥》。
  // Heights in the documents are referred to the bridge foundation, not the
  // moving water surface. Model datum is 1 m below water for Rongguang.
  function rongguang() {
    arch({ name: '融光桥', span: 9.8, spring: .03, rise: 4.9, top: 6, crown: 3.6, width: 3.5,
      ends: [13.14, 10.6], steps: [27, 22], feet: [5.4, 4.7], rail: .61 })
    // 纤道从南端拱下穿过，接沿岸踏步。
    box(3.85, -.28, 0, 1.49, .74, 9.6, base)
    for (let i = -5; i <= 5; i++) box(3.85, .46, i * .86, 1.59, .14, .86, pick(stone))
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++)
      box(4.82 + i * .408, -.12, s * 4, .408, .75 + .074 * i, 1.55, pick(stone))
  }
  function yongfeng() {
    arch({ name: '永丰桥', span: 4.3, spring: 1.65, rise: 2.15, top: 4.5, crown: 2.1, width: 3.1,
      ends: [6.75, 4.35], steps: [19, 11], feet: [3.4, 3.4], sides: [1, 2.36] })
    box(5.2, .07, 0, 1.7, 2.29, 3.4, 0xaaa391)
    box(5.95, 2.36, 0, .18, .77, 3.4, cap)
    for (const s of [-1, 1]) {
      const count = s < 0 ? 7 : 5
      for (let j = 1; j <= count; j++)
        box(5.2, .8, s * (1.55 + .3 * j), 1.7, 1.56 - 1.36 * j / count, .3, pick(stone))
    }
  }

  function keBridge() {
    arch({ name: '柯桥', span: 6.3, spring: .08, rise: 2.6, top: 3.51, crown: 3.8, width: 4.5,
      ends: [8, 8], steps: [14, 14], feet: [4.5, 4.5] })
  }
  function shuiGe() {
    const deck = () => 3.14, depth = () => 5.5
    for (const i of [-1, 0, 1]) {
      place(i * 5.85, 0, 0, 0, () => vault(i ? 2.08 : 3, .12, i ? 2.02 : 2.51, depth, deck, .29, 19))
    }
    for (const a of [0, PI]) place(0, 0, 0, a, () => {
      masonry(3, 3.77, depth, deck)
      masonry(7.93, 9.45, depth, deck)
      profile([[9.45, .12], [13.65, .12], [13.65, .99], [9.45, 3.16]], 0, 5.5, base)
      stairs(9.45, 13.65, 3.35, 1, 13, 5.5, 5.5)
    })
    box(0, 3.14, 0, 18.9, .21, 5.58, cap)
    for (const s of [-1, 1]) {
      box(0, 3.48, s * 2.56, 18.9, .19, .2, timber)
      box(0, 4.22, s * 2.56, 18.9, .12, .17, timber)
      box(0, 6.3, s * 2.56, 18.65, .33, .23, timber)
      for (let i = -3; i <= 3; i++) {
        const x = i * 3
        box(x, 3.35, s * 2.56, .4, .31, .4, base)
        box(x, 3.66, s * 2.56, .26, 2.99, .26, 0x913f2c)
        box(x, 6.12, s * 2.56, .57, .29, .56, timber)
        if (i === 3) continue
        for (let j = 1; j <= 7; j++) box(x + j * .375, 3.64, s * 2.56, .062, .61, .078, timber)
        lantern(x + 1.5, 6.3, s * 2.6, true)
      }
      place(s * 6.12, 0, 0, 0, () => roof(6.62, 7.68, 7.08, 1.49, .27))
      place(s * 9, 0, 0, s * PI / 2, () => {
        profile([[-2.55, 6.54], [2.55, 6.54], [0, 8.13]], 0, .21, timber)
      })
      box(s * 2.79, 3.36, -.98, .18, 4.28, 3, 0x99472f)
      place(s * 2.79, 0, 0, s * PI / 2, () => {
        profile([[-2.81, 7.69], [2.81, 7.69], [0, 10.03]], 0, .19, 0x99472f)
      })
    }
    box(0, 3.36, -2.48, 5.74, 4.28, .21, 0xa44b30)
    box(0, 7.01, 0, 5.7, .89, 5.47, 0xaa4f30)
    roof(7.77, 7.65, 7.7, 2.26, .55)
    for (const facing of [0, PI]) place(0, 0, 0, facing, () => {
      box(0, 6.38, 2.72, 2.43, .71, .25, timber)
      plaque('水阁桥', 0, 6.72, 2.87, .79)
      for (const s of [-1,1]) {
        box(s * 3, 3.89, 2.706, .22, 2.07, .05, 0x3f302b)
        for (let j = 0; j < 5; j++) {
          const dx = s * 3, middle = 4.16 + j * .38
          face([[dx, middle-.11, 2.736], [dx+.072, middle, 2.736],
            [dx, middle+.11, 2.736], [dx-.072, middle, 2.736]], 0xc89858)
        }
      }
    })
  }
  return { rongguang, yongfeng, keBridge, shuiGe, arch }
}
