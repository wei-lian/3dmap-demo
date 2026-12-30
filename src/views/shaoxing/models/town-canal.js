import { MeshStandardMaterial } from 'three'

const { PI, cos, sin } = Math
const stones = [0xafa993, 0x9a9689, 0xb9b5aa, 0x959287]
const pavers = [0xbab9ae, 0xafa99e, 0xc1c0b8, 0xb4b3a8]
const bark = 0x67503d, leaves = [0x86aa61, 0x8cb258, 0x617f4d, 0x427354, 0x749658]

export function canal(workshop) {
  const { part, place, box, beam, face, solid, turn, pick, random } = workshop
  function slab(width, depth, halfCanal, halfBranch = 0) {
    part('水乡地基', () => {
      box(0, -3, 0, width, 2.41, depth, 0x86735d)
      box(0, -2.93, 0, width + .04, .21, depth + .04, 0x524b41)
      box(0, -1.28, 0, width + .05, .46, depth + .05, 0xb6a488)
      for (const a of [0, PI]) place(0, 0, 0, a, () => {
        const d = depth / 2 - halfCanal
        const w = halfBranch ? width / 2 - halfBranch : width
        for (const s of (halfBranch ? [-1, 1] : [0])) {
          const x = (w / 2 + halfBranch) * s
          box(x, -.6, halfCanal + d / 2, w, 1.6, d, 0xc9c3b4)
        }
      })
    })
    const water = new MeshStandardMaterial({ vertexColors: true, roughness: .26, metalness: .09 })
    water.name = '运河 · 青绿'
    part('河水与波光', () => {
      box(0, -.59, 0, width, .59, halfCanal * 2, 0x509b99)
      if (halfBranch) for (const s of [-1, 1]) {
        const d = depth / 2 - halfCanal
        box(0, -.59, s * (halfCanal + d / 2), halfBranch * 2, .59, d, 0x509b99)
      }
      for (let j = 0; j < 455; j++) {
        const branch = halfBranch && j % 4 === 0, w = branch ? .13 : .49 + random() * 1.54
        const x = (random() - .5) * (branch ? halfBranch * 2 - .4 : width - 2.1)
        const z = (random() - .5) * (branch ? depth - 2 : halfCanal * 2 - .16)
        const d = branch ? .65 + random() * .98 : .035 + random() * .09
        const y = .006 + j * .00001
        face([[x - w / 2, y, z], [x, y, z + d / 2], [x + w / 2, y, z], [x, y, z - d / 2]],
          pick([0x76c3bc, 0x418e8c, 0x56b9ae, 0x93cdc6]))
      }
    }, water)
  }

  // +Z is the waterward face of the revetment, -Z the pedestrian paving.
  function bank(length, rows) {
    const n = Math.ceil(length / 1.41), w = length / n
    box(0, .01, .24, length, .013, .49, 0x3f8581)
    for (let i = 0; i < n; i++) {
      const x = (i + .5) * w - length / 2
      box(x, -.2, 0, w, .99, .24, pick(stones))
      box(x, .79, -.05, w, .225, .47, pick(pavers))
      for (let j = 0; j < rows; j++) {
        const z = -.6 - j * .67
        const color = pick(pavers)
        const left = x - w / 2 + .014, right = x + w / 2
        face([[left, 1.009, z + .326], [right, 1.009, z + .326],
          [right, 1.009, z - .326], [left, 1.009, z - .326]], color)
        const fissure = [[left-.017,1.007,z+.335], [left,1.007,z+.335],
          [left,1.007,z-.335], [left-.017,1.007,z-.335]]
        face(fissure, 0x8b887e)
        face([[left,1.007,z+.336], [right,1.007,z+.336],
          [right,1.007,z+.324], [left,1.007,z+.324]], 0x8b887e)
      }
    }
  }

  function wharf() {
    for (let j = 0; j < 6; j++) box(0, -.17, .36 + j * .28, 3.26, 1.05 - j * .14, .29, pick(stones))
    for (const s of [-1, 1]) {
      turn(s * 1.42, -.29, 2.22, [[0, .12], [1.06, .12]], 7, bark)
      turn(s * 1.42, .53, 2.22, [[0, .15], [.1, .15]], 7, 0xccaa74)
    }
  }
  function person(x, y, z, angle = 0, hat = false) {
    place(x, y, z, angle, () => {
      const cloth = hat ? 0x314350 : pick([0xc4553c, 0x33586e, 0xf0d495, 0x558080, 0xeae4d4])
      const skin = 0xd89f76, navy = 0x323944
      for (const s of [-1, 1]) {
        beam([s * .1, .04, s * .12], [s * .1, .83, 0], .14, .15, navy)
        box(s * .1, 0, s * .12 + .037, .16, .098, .27, 0x282322)
        beam([s * .196, 1.23, 0], [s * .26, .78, -s * .11], .141, .127, cloth)
        box(s * .26, .69, -s * .11, .1, .15, .11, skin)
      }
      turn(0, .72, 0, [[0, .22], [.51, .23], [.66, .14]], 6, cloth, .76)
      turn(0, 1.36, 0, [[0, .093], [.16, .158], [.31, .143]], 6, skin)
      turn(0, 1.57, -.023, [[0, .169], [.1, .144], [.15, .096]], 7, navy)
      for (const s of [-1,1]) {
        box(s*.051, 1.492, .128, .024, .033, .019, 0x3c2d25)
        box(s*.136, 1.451, 0, .035, .076, .032, skin)
      }
      box(0, 1.43, .121, .05, .013, .014, 0x8c5340)
      box(0, 1.39, -.122, .2, .2, .043, navy)
      beam([-.134, 1.26, .119], [0, 1.13, .18], .043, .025, 0xeae1cf)
      beam([.134, 1.26, .119], [0, 1.13, .18], .043, .025, 0xeae1cf)
      if (hat) turn(0, 1.64, 0, [[0, .31], [.18, .056]], 10, 0xe6bd77)
    })
  }

  function boat() {
    const hull = 0x2b2823, reed = 0xb78d52, tarp = 0x243338
    const knots = [[-3.55, .08, .73], [-2.55, .53, .41], [-1.61, .69, .38],
      [1.56, .69, .38], [2.58, .52, .43], [3.55, .08, .81]]
    for (let j = 1; j < knots.length; j++) {
      const [x, w, h] = knots[j - 1], [u, b, v] = knots[j]
      const contour = (s, dy) => [[x, h + dy, w * s], [u, v + dy, b * s], [u, v + dy, -b * s], [x, h + dy, -w * s]]
      solid(contour(1, 0), contour(.7, -.57), 0x775444, hull)
      for (const side of [-1, 1]) beam([x, h, w * side], [u, v, b * side], .097, .13, hull)
    }
    const arch = (x, a, r) => [x, .41 + r * sin(a), r * cos(a)]
    for (const x of [-1.47, -.34, .79]) {
      for (let i = 0; i < 10; i++) {
        const a = i * PI / 10, b = (i + 1) * PI / 10
        const shell = r => [arch(x, a, r), arch(x + .98, a, r), arch(x + .98, b, r), arch(x, b, r)]
        solid(shell(.73), shell(.67), tarp)
        for (const edge of [x, x + .98]) beam(arch(edge, a, .74), arch(edge, b, .74), .047, .047, reed)
      }
    }
    box(-1.95, .41, 0, .32, .12, 1.14, reed)
    box(-2.44, .394, 0, .68, .114, .87, reed)
    person(-2.45, .508, 0, PI / 2, true)
    beam([-2.34, 1.36, -.24], [-3.96, -.25, -.97], .064, .078, reed)
    beam([-3.6, .1, -.81], [-4.09, -.37, -1.01], .14, .094, bark)
  }

  function tree(x, z, height, willow = false) {
    place(x, 1, z, PI * random(), () => {
      const h = height
      turn(0, 0, 0, [[0, .076 * h], [.18 * h, .043 * h], [.69 * h, .025 * h]], 7, bark)
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4, dx = i ? cos(a) * .19 * h : 0, dz = i ? sin(a) * .19 * h : 0
        const y = (i ? .59 + random() * .18 : .84) * h, r = h * (.13 + random() * .083)
        beam([0, .32 * h, 0], [dx, y, dz], .18, .18, bark)
        turn(dx, y - .81 * r, dz, [[0, .47 * r], [.55 * r, r], [1.23 * r, r * .89], [1.74 * r, .41 * r]], 6, pick(leaves))
        if (!willow || !i) continue
        for (let j = 0; j < 6; j++) {
          const u = dx + r * .84 * cos(j), v = dz + r * .84 * sin(j)
          beam([u, y, v], [u + .27, y * (.24 + .46 * random()), v], .12, .17, pick(leaves))
        }
      }
    })
  }
  return { slab, bank, tree, person, wharf, boat }
}
