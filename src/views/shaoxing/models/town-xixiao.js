import { MeshStandardMaterial } from 'three'
import { townWorkshop } from './town-mesh.js'
import { oldStreets } from './town-streets.js'
import { canal } from './town-canal.js'
import { bridges } from './town-bridges.js'
import { townFinish } from './town-finish.js'

const { PI, atan2, hypot } = Math
const wood = 0x584638

// 西小路与新河弄交会处。以市域水系图的谢公桥为原点，西小河在此段
// 近南北向，东侧新河口向东收窄。局部驳岸、踏步、巷道按街景补形。
export function westLane() {
  const w = townWorkshop('西小路古街 · 西小河', 128960047)
  const { root, box, solid, place, part, pick, turn, random, beam, face } = w
  const a = oldStreets(w, townFinish(w)), c = canal(w), b = bridges(w, a)
  root.userData.metresPerUnit = 1
  const near = 6.4, outer = 36, reach = 63
  const corner = [[near, .2], [outer, 6.5], [outer, 21.6], [near, 24]]
  function tract(corners, top, bottom, color) {
    const layer = y => corners.map(([x, z]) => [x, y, z])
    solid(layer(top), layer(bottom), color)
  }
  part('西小路与新河弄 · 河岸', () => {
    box(0, -3, 0, outer * 2, 2.45, reach * 2, 0x86735d)
    box(0, -2.93, 0, outer * 2 + .04, .21, reach * 2 + .04, 0x524b41)
    box(0, -1.28, 0, outer * 2 + .05, .46, reach * 2 + .05, 0xb6a488)
    box(-(near + outer) / 2, -.55, 0, outer - near, 1.55, reach * 2, 0xb4aea2)
    tract([corner[0], corner[1], [outer, -reach], [near, -reach]], 1, -.55, 0xcfc9bb)
    tract([[near, reach], [outer, reach], corner[2], corner[3]], 1, -.55, 0xbbb6aa)
    place(-near, 0, 0, PI / 2, () => c.bank(2 * reach, 5))
    place(near, 0, -31.4, -PI / 2, () => c.bank(63.2, 2))
    place(near, 0, 43.5, -PI / 2, () => c.bank(39, 2))
    for (const [i, j] of [[0, 1], [2, 3]]) {
      const [x, z] = corner[i], [u, v] = corner[j]
      place((x + u) / 2 - .26, 0, (z + v) / 2, atan2(z - v, u - x), () => c.bank(hypot(x - u, z - v) - .56, 3))
    }
    for (const z of [-44, -26, 6, 42]) place(-near, 0, z, PI / 2, c.wharf)
    for (const z of [-49, -16, 36]) place(near, 0, z, -PI / 2, c.wharf)
  })
  const water = new MeshStandardMaterial({ vertexColors: true, roughness: .28, metalness: .07 })
  water.name = '西小河 · 水色'
  part('西小河与新河', () => {
    box(0, -.55, 0, near * 2, .55, reach * 2, 0x53918b)
    tract([...corner].reverse(), 0, -.55, 0x53918b)
    for (let i = 0; i < 420; i++) {
      const main = i < 340
      const x = main ? (random() - .5) * 12 : 7 + random() * 28
      const z = main ? (random() - .5) * 124 : 7 + random() * 14.4
      const dx = main ? .037 : .75, dz = main ? .78 : .037
      const y = .004 + i * .00001
      face([[x - dx, y, z], [x, y, z + dz], [x + dx, y, z], [x, y, z - dz]],
        pick([0x77b1a9, 0x70aaa8, 0x3f8585]))
    }
  }, water)

  // 七折边，东西两坡 15.25 / 11.5，顶平台 3.85，净宽 2.95 另加两侧垂带。
  // https://c.m.163.com/news/a/L5M9JGVV0530MKMJ.html
  // https://www.sohu.com/na/409720903_120363919
  part('谢公桥 · 七折边拱', () => {
    b.arch({ name: '谢公桥', span: 7.4, spring: 0, rise: 4.65, top: 5.36, crown: 3.85, width: 3.51,
      ends: [13.425, 17.175], steps: [20, 21], feet: [3.51, 3.51], stones: 7, rail: .65 })
    for (const s of [-1, 1]) for (const east of [-1, 1]) {
      const x = east > 0 ? 15.19 : -11.62
      box(x, .01, s * 1.52, .33, 1.87, .37, 0x8d897d)
      turn(east * 1.925, 6.14, s * 1.615, [[0, .14], [.11, .19], [.28, .07]], 8, 0xb3b0a9)
    }
  })

  function terrace(label, side, start, end, n, back = false) {
    const span = (end - start) / n
    for (let i = 0; i < n; i++) {
      const z = start + (i + .5) * span
      const d = 7.3 + 1.18 * random()
      const setback = back ? 22.94 : side === -1 ? 9.78 : 8.06 + random() * .9
      part(label + ' · ' + (i + 1), () => place(side * (setback + d / 2), 1, z, -side * PI / 2, () => {
        a.house(span - 1.02, d, pick([2, 2, 1]), back ? 'lane' : 'home', i % 3 === 1, pick([0xe5decf, 0xe9e3d5, 0xdad4c8, 0xe8e9e4]), i)
        if (back) return
        place(0, 0, d / 2, 0, () => {
          if (side === -1) {
            a.market(0, span, false, null, true, [-44,-26,42].map(dock => z-dock))
            if (i === 1 || i === 3) {
              box(1.67, 1.66, .07, .68, .28, .09, 0x364552)
              w.inscribe('西小路', 1.67, 1.8, .115, .59, .207)
            }
            if (i % 2 === 1) a.lantern(-span * .27, 2.9, 3.08)
          } else {
            // Timber landing and balustrade jutting out above the water.
            const end = setback - near + .82, width = span * .65
            for (const s of [-1, 1]) {
              const x = s * (width / 2 - .09)
              box(x, -1.26, end - .13, .18, 2.18, .18, wood)
              box(x, .14, .67, .13, .72, .13, wood)
              box(x, .79, (end + .57) / 2, .1, .09, end - .57, wood)
            }
            box(0, -.12, (end + .55) / 2, width, .26, end - .55, wood)
            for (let j = 1; j <= 12; j++) box((j / 13 - .5) * width, .11, end - .13, .066, .69, .066, wood)
            box(0, .79, end - .13, width, .095, .12, wood)
            if (i % 2 === 1) {
              beam([-2.5, 2.6, 1.43], [2.5, 2.6, 1.43], .055, .055, wood)
              for (const s of [-1, 1]) beam([s * 2.21, 2.6, 0], [s * 2.21, 2.6, 1.46], .06, .06, wood)
              for (let k = -2; k <= 2; k++)
                box(k * .88, 1.43, 1.43, .72, 1.19, .032, pick([0x70939a, 0xe8dcc4, 0xb77658]))
            }
          }
        })
      }))
    }
  }
  terrace('临水木廊', -1, -61.4, -5.72, 6)
  terrace('南段石板街', -1, 10.4, 61.4, 5)
  terrace('沿河旧居', 1, -61.4, -6.52, 5)
  terrace('新河口台门', 1, 27.35, 61.4, 3)
  terrace('西巷', -1, -61, -5, 4, true)
  terrace('西巷南', -1, 7, 61, 4, true)
  terrace('新河弄', 1, -61, -6, 4, true)
  terrace('东巷', 1, 27, 61, 3, true)

  part('河岸与庭院植栽', () => {
    for (const [x, z] of [[-7.9, 3.36], [-7.7, -4.13], [9.17, -4.08], [8.5, 25.75], [31.58, 23.67]])
      c.tree(x, z, 7, true)
    for (const s of [-1, 1]) for (const z of [-52, -27, -7, 32, 47])
      c.tree(20.25 * s, z, 6.4 + random() * 2.3)
  })
  part('石板路行人', () => {
    c.person(.09, 5.36, 1.06, PI * .56)
    c.person(-.9, 5.36, .96, PI * .43)
    for (const z of [-37, -18, 13.6, 15.4, 33]) c.person(-7.39, 1.01, z, z > 15 ? 0 : PI)
  })
  part('摇橹与乌篷', () => {
    place(1.3, 0, -28, -PI / 2, c.boat)
    place(-.7, 0, 26, PI / 2 - .15, c.boat)
    place(19, 0, 14.6, -.17, c.boat)
  })
  return root
}
