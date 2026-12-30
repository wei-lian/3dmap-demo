import { townWorkshop } from './town-mesh.js'
import { oldStreets } from './town-streets.js'
import { canal } from './town-canal.js'
import { bridges } from './town-bridges.js'
import { westLane } from './town-xixiao.js'
import { townFinish } from './town-finish.js'

const { PI } = Math

// Coordinates are metres east, up, south. Surveyed dimensions used here are
// limited to the documented bridges. Other spans, plot lines, elevations
// and the distance between buildings are reconstructions, not survey data.
export const townViews = {
  xixiao: [
    { name: '谢公桥', target: [0, 2.66, 0], distance: 26, dir: [.2, .37, 1] },
    { name: '西小河木廊', target: [-7.59, 2.57, -19], distance: 9, dir: [.86, .17, 1] },
    { name: '沿河旧居', target: [7.6, 3.53, -27], distance: 14, dir: [-1, .31, .46] },
    { name: '新河口', target: [7, 1.65, 9], distance: 25, dir: [1, .55, .68] }
  ],
  keqiao: [
    { name: '融光桥', target: [12, 3, 0], distance: 28, dir: [1, .43, .25] },
    { name: '永丰桥', target: [0, 2.6, -11], distance: 19, dir: [.26, .45, 1] },
    { name: '柯桥', target: [0, 2.2, 12], distance: 21, dir: [-.37, .56, -1] },
    { name: '古纤道', target: [12, 1.9, 3.74], distance: 9, dir: [1, .18, -.32] }
  ],
  anchang: [
    { name: '水阁桥', target: [28, 4.3, 0], distance: 29, dir: [-1, .35, -.2] },
    { name: '腊味长廊', target: [-21.2, 2.49, -10.63], distance: 10, dir: [.56, .19, 1] },
    { name: '仁昌酱园', target: [6, 2, 20], distance: 33, dir: [.42, 1, -.78] },
    { name: '乌篷船', target: [-18, .96, -1.6], distance: 10, dir: [.51, .41, 1] }
  ]
}

export function buildTown(id) {
  if (id === 'xixiao') return westLane()
  const keqiao = id === 'keqiao'
  if (!keqiao && id !== 'anchang') throw new Error('未知古镇 ' + id)
  const w = townWorkshop(keqiao ? '柯桥古镇 · 三桥四水' : '安昌古镇 · 东市街', keqiao ? 890 : 4927)
  const { root, place, part, box, pick, turn, random } = w
  const finish = townFinish(w)
  const a = oldStreets(w, finish), c = canal(w), b = bridges(w, a)
  const width = keqiao ? 124 : 144, depth = keqiao ? 88 : 70
  const river = keqiao ? 7 : 8.6
  root.userData.metresPerUnit = 1
  c.slab(width, depth, river, keqiao ? 4.35 : 0)
  part('驳岸与石埠', () => {
    for (const angle of [0, PI]) place(0, 0, 0, angle, () => {
      if (keqiao) for (const s of [-1, 1]) {
        place(33.175 * s, 0, -river, 0, () => c.bank(57.65, 6))
        place(4.35 * s, 0, -25.5, -s * PI / 2, () => c.bank(37, 5))
      }
      else place(0, 0, -river, 0, () => c.bank(width, 6))
      for (const x of (keqiao ? [-45, 27] : [-36, 14, 56])) place(x, 0, -river, 0, c.wharf)
    })
  })

  function row(label, x0, x1, z, n, mode, angle = 0, floors = 0) {
    const span = (x1 - x0) / n
    for (let i = 0; i < n; i++) {
      const x = x0 + (i + .5) * span, d = 7.6 + random() * 1.25
      const levels = floors || pick([1, 2, 2, 2])
      const frontage = mode === 'market' ? -13.96 - d / 2 : z
      part(label + ' · ' + (i + 1), () => place(x, 1, frontage, angle, () => {
        const ochreWall = mode === 'market' && i % 3 === 1
        a.house(span - 1.08, d, levels, mode, i % 3 === 0, ochreWall ? 0xe6b361 : undefined, i)
        if (mode === 'market') place(0, 0, d / 2, 0, () => a.market(0, span, i % 3 !== 0, pick(['茶', '酒'])))
      }))
    }
  }
  function life(trees, people, boats) {
    part('垂柳与香樟', () => trees.forEach(args => c.tree(...args)))
    part('行人', () => {
      for (const [x, z, y = 1.02] of people) c.person(x, y, z, random() * PI * 2)
    })
    boats.forEach(([x, z, angle], i) =>
      part('乌篷船 · ' + (i + 1), () => place(x, 0, z, angle, c.boat)))
  }
  if (keqiao) {
    // 陈树尧 2021-03-01 https://baijiahao.baidu.com/s?id=1693011203720860470
    // 陈树尧 2021-02-28 https://baijiahao.baidu.com/s?id=1692909087882158882
    part('融光桥 · 南北石阶与纤道', () => place(12, 0, 0, -PI / 2, b.rongguang))
    part('永丰桥 · 东端分向石阶', () => place(0, 0, -11, 0, b.yongfeng))
    part('柯桥', () => place(0, 0, 12, 0, b.keBridge))
    part('桥畔花钵', () => {
      for (const [x, z] of [[19, 7.6], [21, 7.6], [23, 7.6], [17.5, 8.1], [16, 8],
        [5.1, 8.1], [7.6, 8.1], [-5.1, -7.6], [-7.5, -7.6], [-9.8, -7.6],
        [5.1, -7.6], [7.6, -7.6], [17.7, -7.6], [20, -7.6], [22.4, -7.6]]) {
        turn(x, 1, z, [[0, .34], [.49, .62], [.72, .57], [.79, .65]], 10, 0xb19b74)
        for (let k = 0; k < 6; k++) {
          const bx = x + Math.cos(k) * .37, bz = z + Math.sin(k) * .37
          turn(bx, 1.62, bz, [[0, .13], [.34, .34], [.51, .14]], 5, pick([0x829d4d, 0x587c43, 0x95ae4e]))
          if (k % 2) turn(bx, 2.11, bz, [[0, .079], [.17, .096]], 6, pick([0xb44e3f, 0xcd7355]))
        }
      }
    })
    row('北岸西街', -60, -10, -17.7, 5, 'shop')
    row('北岸东街', 19, 61, -17, 4, 'home')
    row('西官塘', -60, -10, 18, 5, 'home', PI)
    row('东官塘', 19, 61, 17, 4, 'shop', PI)
    for (const s of [-1, 1]) {
      row(s < 0 ? '西侧后巷' : '西侧台门', -60, -21, s * 34.4, 3, 'lane', s < 0 ? 0 : PI)
      row(s < 0 ? '东侧台门' : '东侧后巷', 22, 60, s * 34.4, 3, 'lane', s < 0 ? PI : 0)
      for (const side of [-1, 1]) for (let i = 0; i < 2; i++) {
        const prefix = side === 1 ? '东' : '西'
        part((s === 1 ? '柯水' : '永丰桥河沿') + prefix + (i + 1), () =>
          place(side * 12.76, 1, s * (27.66 + i * 10.85), -side * PI / 2, () =>
            a.house(9.62, 8.1, pick([1, 2]), 'home', i === 0)))
      }
    }
    life([[-55, -9, 8, true], [-31, -10, 7], [-8, -16, 7.8], [18, -10, 7],
      [48, -9, 8.7, true], [58, 9.6, 8], [-35, 10, 8.5, true], [-13, 9, 5.8],
      [34, 10, 6.6], [-6, 34, 7], [6.8, -31, 8, true], [8, 18, 6],
      [-53, 26, 9], [33, -26, 8.5], [-33, -25.5, 8], [51, 26, 8]],
    [[11.02, -.81, 6], [11.16, .7, 6], [0, -11.98, 4.5], [.3, 13.59, 3.51], [16.9, 9.8],
      [-17, -9], [-18, -8.3], [-34, -11], [-43, 10], [22, 9], [24, 8], [7, -20], [42, -10]],
    [[-30, 1, -.13], [-9, -2.3, .15], [34, .5, PI], [1.67, 27, PI / 2], [-1, -31, -PI / 2]])
  } else {
    // 水阁桥及东市街建筑特征参考 https://baijiahao.baidu.com/s?id=1686153182153339647
    part('水阁桥 · 三孔石拱与赭色阁楼', () => place(28, 0, 0, -PI / 2, b.shuiGe))
    part('滨河红木花槽', () => {
      for (const s of [-1, 1]) for (let j = -17; j <= 17; j++) {
        const x = j * 4, z = s * 8.87
        if ([-47, 28, 36 * s, -14 * s, -56 * s].some(stop => Math.abs(x - stop) < 4.5)) continue
        box(x, 1, z, 3.74, .38, .42, 0x8d3424)
        box(x, 1.37, z, 3.82, .084, .47, 0xaa4934)
        for (let i = -3; i <= 3; i++) {
          const peak = .26 + random() * .16
          turn(x + i * .51, 1.4, z, [[0, .23], [.16, .33], [peak, .18]],
            5, pick([0x4d7249, 0x789843, 0x637f4e]), .74)
          if ((i + j) % 3 === 0) turn(x + i*.51, 1.388 + peak, z,
            [[0,.046],[.076,.093]], 5, (i % 2 === 0) ? 0xf29e57 : 0xd86358)
        }
      }
    })
    part('西侧石拱桥', () => place(-47, 0, 0, -PI / 2, () =>
      b.arch({ span: 11.4, spring: 0, rise: 3.25, top: 4.59, crown: 4, width: 3.11,
        ends: [11.72, 11.72], steps: [21, 21], feet: [3.6, 3.6] })))
    row('北岸商市西段', -71, -50, 0, 2, 'market', 0, 2)
    row('东市街腊味长廊', -43, 23, 0, 7, 'market', 0, 2)
    row('水阁桥东铺', 34, 71, 0, 4, 'market', 0, 2)
    row('街后巷', -70, 22, -29, 7, 'lane')
    row('北岸后街', 35, 70, -29, 3, 'lane')
    row('台门民居', -71, -15, 18, 5, 'home', PI)
    row('油车弄东', 34, 71, 17, 3, 'home', PI)
    row('南岸里弄', -71, -15, 29, 4, 'lane', PI)
    row('南岸东宅', 34, 71, 29, 3, 'lane', PI)
    part('仁昌酱园 · 台门', () => place(6, 1, 13, PI, () => {
      for (const s of [-1, 1]) {
        box(s * 9.61, 0, 0, 15.2, 2.96, .39, 0xebdfc6)
        box(s * 9.61, 2.96, 0, 15.27, .2, .74, 0x36434a)
        box(s * 2.26, 0, 0, .69, 4.19, .83, 0x787267)
        box(s * 17.1, 0, -10, .38, 2.94, 20, 0xe7dfce)
        box(s * 17.1, 2.94, -10, .77, .21, 20, 0x384248)
        for (const t of [4.55, 7.24, 11.84, 14.53]) a.windowBay(t * s, 1.14, .22, 1.48, .96, false, true)
        for (let k = 0; k < 3; k++) a.lantern(9.55 * s, 3.12 - k * .81, .56)
      }
      box(0, 3.1, 0, 5.3, 1.19, .67, 0xe0dac4)
      a.plaque('仁昌酱园', 0, 3.69, .47, .78)
      a.roof(4.33, 6.56, 2.82, .81, .39)
      for (const s of [-1, 1]) a.lantern(s * 2.57, 4.19, 1, true)
    }))
    part('仁昌酱园 · 日晒酱缸', () => {
      for (let i = 0; i < 16; i++) for (let j = 0; j < 6; j++) {
        const x = -8.5 + 1.76 * i + (i >= 8 ? 2.7 : 0), z = 15.62 + j * 1.84
        turn(x, 1, z, [[0, .36], [.77, .64], [.97, .63], [1, .69]], 9, 0x593a2e)
        turn(x, 2, z, [[0, .78], [.11, .78], [.52, .14]], 9, pick([0xb97b3e, 0xdfac62, 0xc18c4c]))
        if (i === 7 || i === 8 || j === 0) {
          turn(x, 1.78, z, [[0, .647], [.043, .647]], 9, 0x30251c)
          turn(x, 2.291, z, [[0, .516], [.046, .444]], 9, 0x87683b)
          turn(x, 2.495, z, [[0, .14], [.128, .095]], 7, 0x806139)
        }
      }
      for (let j = 0; j < 16; j++) for (let i = 0; i < 3; i++) {
        const l = i * 1.15 + 3.94, r = l + 1.125, top = 14.08 + j * .69
        w.face([[l, 1.009, top+.67], [r, 1.009, top+.67], [r, 1.009, top], [l, 1.009, top]], [0xa09985,0xb8b5a8,0xaaa896][(i + 2*j)%3])
      }
      for (const sign of [-1, 1]) finish.flowerPot(6 + sign * 2.38, 1, 13.82, true)
    })
    row('酱园南房', -10.4, 22.6, 29.79, 2, 'lane', PI, 1)
    life([[-66, 10, 7, true], [-54, -9.1, 6], [-36, 10, 8.1, true], [-19, 10, 7],
      [4, 10.5, 7.6], [21, 10, 6.1], [39, 10, 7], [64, 9.55, 7.4, true],
      [32.5, -15, 8.1], [-46, -17, 8], [28, -25, 8], [28, 28, 8.5],
      [-29, -9.2, 5], [2, -9.4, 5], [47, -9.04, 5]],
    [[-6, -11.8], [-16, -11.78], [-15, -11.76], [-44, -9.6], [26.06, -2, 3.35], [26.13, 1, 3.35],
      [-47.96, -.4, 4.59], [-22, 11], [8, 10], [9, 11], [47, 10], [17.6, -11.7], [59, -9.68]],
    [[-18, -1.6, .23], [-32, 3.8, PI], [-61, -1, .09], [12, -4.8, -.09], [45, 1.3, PI + .31], [57, -5, PI]])
  }
  return root
}
