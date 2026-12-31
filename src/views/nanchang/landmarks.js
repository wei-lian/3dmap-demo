import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { finishLandmark } from './landmark-finish.js'
import { createJiangxiMuseum } from './museum-landmark.js'
import { createWanshougong } from './wanshou-landmark.js'

// Landmark geometry is kept self-contained for later replacement by measured assets.
export const DETAILED_LANDMARK_IDS = ['tengwang', 'shengjin', 'nanchang-star', 'bayi-square', 'bayi-museum', 'jiangxi-museum', 'wanshougong']

function makeMaterial(color, options = {}) {
  return new T.MeshStandardMaterial({
    color,
    roughness: .78,
    metalness: .04,
    ...options
  })
}

function box(root, width, height, depth, x, y, z, color, options = {}) {
  const mesh = new T.Mesh(new T.BoxGeometry(width, height, depth), makeMaterial(color, options))
  mesh.position.set(x, y, z)
  root.add(mesh)
  return mesh
}

function cylinder(root, radiusTop, radiusBottom, height, x, y, z, color, segments = 12, options = {}) {
  const mesh = new T.Mesh(new T.CylinderGeometry(radiusTop, radiusBottom, height, segments), makeMaterial(color, options))
  mesh.position.set(x, y, z)
  root.add(mesh)
  return mesh
}

// Create a support strut between two points for the wheel and tower details.
function strut(root, a, b, radius, color) {
  const start = new T.Vector3(...a)
  const end = new T.Vector3(...b)
  const axis = end.clone().sub(start)
  const mesh = cylinder(root, radius, radius, axis.length(), 0, 0, 0, color, 10)
  mesh.position.copy(start).add(end).multiplyScalar(.5)
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize())
  return mesh
}

function hipRoof(root, width, depth, y, rise, color, overhang = 0) {
  const w = width / 2 + overhang
  const d = depth / 2 + overhang
  const ridge = width * .24
  const corners = [[-w, -d], [w, -d], [w, d], [-w, d]]
  const inner = [[-ridge, 0], [ridge, 0], [ridge, 0], [-ridge, 0]]
  const vertices = [], indices = []
  // Curved roof surfaces lift the corners and flatten near the eaves.
  for (let face = 0; face < 4; face++) {
    const next = (face + 1) % 4
    const offset = vertices.length / 3
    for (let row = 0; row <= 5; row++) {
      const t = row / 5
      for (let col = 0; col <= 12; col++) {
        const u = col / 12
        const lerp = (a, b, f) => a + (b - a) * f
        const x = lerp(lerp(corners[face][0], corners[next][0], u), lerp(inner[face][0], inner[next][0], u), t)
        const z = lerp(lerp(corners[face][1], corners[next][1], u), lerp(inner[face][1], inner[next][1], u), t)
        const lift = rise * .32 * Math.abs(2 * u - 1) ** 8 * (1 - t) ** 2
        vertices.push(x, y + rise * t ** 1.35 + lift, z)
      }
    }
    for (let row = 0; row < 5; row++) for (let col = 0; col < 12; col++) {
      const a = offset + row * 13 + col
      indices.push(a, a + 13, a + 1, a + 1, a + 13, a + 14)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mesh = new T.Mesh(geometry, makeMaterial(color, { roughness: .9, side: T.DoubleSide }))
  root.add(mesh)
  box(root, ridge * 2, 2, 2, 0, y + rise, 0, color)
  return mesh
}

function eave(root, width, depth, y, color) {
  box(root, width, 2.4, depth, 0, y, 0, color, { roughness: .9 })
}

function balustrade(root, width, depth, y, color = 0xc88954) {
  const rail = 2.2
  box(root, width, rail, rail, 0, y, -depth / 2, color)
  box(root, width, rail, rail, 0, y, depth / 2, color)
  box(root, rail, rail, depth, -width / 2, y, 0, color)
  box(root, rail, rail, depth, width / 2, y, 0, color)
  const countX = Math.max(2, Math.floor(width / 16))
  const countZ = Math.max(2, Math.floor(depth / 16))
  for (let i = 1; i < countX; i++) {
    const x = -width / 2 + width * i / countX
    box(root, 1.2, 12, 1.2, x, y - 6, -depth / 2, color)
    box(root, 1.2, 12, 1.2, x, y - 6, depth / 2, color)
  }
  for (let i = 1; i < countZ; i++) {
    const z = -depth / 2 + depth * i / countZ
    box(root, 1.2, 12, 1.2, -width / 2, y - 6, z, color)
    box(root, 1.2, 12, 1.2, width / 2, y - 6, z, color)
  }
}

// 静态构件按材质合并，保留各构件在模型中的变换。
function mergeStaticLandmark(root) {
  root.updateMatrixWorld(true)
  const inverse = root.matrixWorld.clone().invert()
  const batches = new Map()
  root.traverse(node => {
    if (!node.isMesh) return
    const material = node.material
    const key = [material.color.getHex(), material.roughness, material.metalness, material.side].join(':')
    if (!batches.has(key)) batches.set(key, { material: material.clone(), parts: [] })
    const geometry = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone()
    for (const name of Object.keys(geometry.attributes)) if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name)
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals()
    geometry.applyMatrix4(inverse.clone().multiply(node.matrixWorld))
    batches.get(key).parts.push(geometry)
    node.geometry.dispose()
    material.dispose()
  })
  root.clear()
  for (const { material, parts } of batches.values()) {
    const geometry = mergeGeometries(parts)
    for (const part of parts) part.dispose()
    root.add(new T.Mesh(geometry, material))
  }
}

function makeTengwang() {
  const root = new T.Group()
  root.name = '滕王阁·实景结构细化'
  const red = 0xb84f3f
  const darkRed = 0x8b3931
  const roof = 0x314d4b
  const gold = 0xd8a75b
  const stone = 0xb58a69

  box(root, 166, 16, 126, 0, 8, 0, stone)
  box(root, 132, 17, 94, 0, 24.5, 0, 0x9d5b45)
  // Two stone podium levels and the broad east-facing entrance stairs.
  for (let i = 0; i < 10; i++) {
    // Each tread rests on masonry down to the ground, including at the sides.
    const height = (i + 1) * 3.3
    box(root, 70 + i * 3, height, 7, 0, height / 2, 104 - i * 5, stone)
  }
  for (const x of [-58, 58]) box(root, 20, 7, 74, x, 30, 0, stone)

  const floors = [
    { y: 42, width: 112, depth: 78, height: 17 },
    { y: 61, width: 104, depth: 72, height: 17 },
    { y: 80, width: 96, depth: 66, height: 17 },
    { y: 99, width: 86, depth: 60, height: 17 }
  ]
  for (const [index, level] of floors.entries()) {
    box(root, level.width, level.height, level.depth, 0, level.y, 0, red)
    const columnColor = index % 2 ? red : darkRed
    const inset = 7
    for (const x of [-level.width / 2 + inset, level.width / 2 - inset]) {
      for (const z of [-level.depth / 2 + inset, level.depth / 2 - inset]) {
        cylinder(root, 3.2, 3.8, level.height + 4, x, level.y, z, columnColor, 10)
      }
    }
    // Dark recessed windows break up the red wall mass in four elevations.
    for (const x of [-level.width * .28, 0, level.width * .28]) {
      for (const side of [-1, 1]) {
        const z = side * (level.depth / 2 + .7)
        box(root, 12, 11, 1.1, x, level.y + 2, z, 0x302f2a)
        for (const dx of [-5.8, -2, 2, 5.8]) box(root, .5, 11, 1.4, x + dx, level.y + 2, z + side * .4, darkRed)
        for (const dy of [-5.2, -1.8, 1.8, 5.2]) box(root, 12, .45, 1.4, x, level.y + 2 + dy, z + side * .4, gold)
      }
    }
    for (const z of [-level.depth * .28, 0, level.depth * .28]) {
      for (const x of [-level.width / 2 - .7, level.width / 2 + .7]) {
        box(root, 1.1, 11, 10, x, level.y + 2, z, 0x302f2a)
        const side = Math.sign(x)
        for (const dz of [-4.8, -1.6, 1.6, 4.8]) box(root, 1.5, 11, .45, x + side * .4, level.y + 2, z + dz, darkRed)
        for (const dy of [-5.2, -1.8, 1.8, 5.2]) box(root, 1.5, .45, 10, x + side * .4, level.y + 2 + dy, z, gold)
      }
    }
    // 檐下的柱列与叠置斗拱沿四面排列。
    for (const side of [-1, 1]) {
      for (const fraction of [-.5, -.4, -.14, .14, .4, .5]) {
        const x = level.width * fraction
        const z = side * (level.depth / 2 + 1.7)
        cylinder(root, 1.15, 1.35, level.height, x, level.y, z, red, 10)
        box(root, 3.4, 1.1, 3.2, x, level.y + level.height / 2 - 1, z, darkRed)
        box(root, 4.5, .9, 4, x, level.y + level.height / 2, z, gold)
      }
      for (const fraction of [-.39, -.14, .14, .39]) {
        const z = level.depth * fraction
        const x = side * (level.width / 2 + 1.7)
        cylinder(root, 1.15, 1.35, level.height, x, level.y, z, red, 10)
        box(root, 4, .9, 4.5, x, level.y + level.height / 2, z, gold)
      }
    }
    eave(root, level.width + 16, level.depth + 14, level.y + level.height / 2 + 1, gold)
    hipRoof(root, level.width + 25, level.depth + 23, level.y + level.height / 2 + 3, 10, roof, 0)
    balustrade(root, level.width + 7, level.depth + 5, level.y - level.height / 2 + 2)
  }

  // Side wings and the upper central ridge make the silhouette closer to the
  // photographed pavilion than a stack of generic boxes.
  for (const x of [-120, 120]) {
    box(root, 56, 8, 32, x * .75, 4, 0, stone)
    box(root, 50, 9, 21, x * .75, 12.5, 0, darkRed)
    const corridor = new T.Group()
    corridor.position.x = x * .75
    root.add(corridor)
    hipRoof(corridor, 55, 27, 18, 5, roof)
    const wing = new T.Group()
    wing.position.x = x
    root.add(wing)
    box(wing, 40, 6, 42, 0, 3, 0, stone)
    box(wing, 30, 28, 32, 0, 20, 0, darkRed)
    eave(wing, 38, 40, 35, gold)
    hipRoof(wing, 44, 46, 37, 10, roof)
    box(wing, 18, 8, 20, 0, 45, 0, red)
    eave(wing, 25, 27, 49, gold)
    hipRoof(wing, 30, 32, 51, 9, roof)
    for (const z of [-10, 10]) cylinder(wing, 2.7, 3.2, 28, 0, 20, z, red, 10)
    // 两座配亭临江立面上的柱、槛窗和窗棂。
    for (const side of [-1, 1]) {
      const face = side * 16.25
      for (const px of [-10, 0, 10]) {
        box(wing, 6.8, 15, .45, px, 21, face, 0x302f2a)
        for (const dx of [-3.4, -1.1, 1.1, 3.4])
          box(wing, .42, 15.5, .65, px + dx, 21, face + side * .2, darkRed)
        for (const dy of [-7.5, -2.5, 2.5, 7.5])
          box(wing, 7.2, .45, .7, px, 21 + dy, face + side * .2, gold)
      }
      for (const px of [-14.5, -5, 5, 14.5])
        cylinder(wing, .95, 1.1, 28, px, 20, face + side * .35, red, 10)
      box(wing, 39, .65, .7, 0, 10, side * 20.1, gold)
      for (let px = -18; px <= 18; px += 3)
        box(wing, .55, 4, .55, px, 8, side * 20.1, darkRed)
    }
    for (const side of [-1, 1]) {
      for (const z of [-18, 0, 18]) {
        box(wing, 1.2, 15, 7, side * 15.5, 22, z * .65, 0x302f2a)
        box(wing, 1.5, 15, 1.2, side * 16, 22, z * .65, gold)
      }
    }
  }
  box(root, 42, 10, 35, 0, 125, 0, red)
  eave(root, 58, 48, 130, gold)
  hipRoof(root, 68, 58, 132, 14, roof)
  cylinder(root, 2.2, 2.8, 10, 0, 150, 0, gold, 10)
  const finial = new T.Mesh(new T.ConeGeometry(4, 8, 8), makeMaterial(gold))
  finial.position.set(0, 155, 0)
  root.add(finial)
  // 石狮由底座、躯干、四足、鬃毛和卷尾组成，避免远看成为两个球体。
  for (const x of [-43, 43]) {
    const carved = 0x656b66, recess = 0x414842
    const oval = (dx, y, z, sx, sy, sz, color = carved) => {
      const mesh = new T.Mesh(new T.SphereGeometry(1, 10, 8), makeMaterial(color, { roughness: .94 }))
      mesh.scale.set(sx, sy, sz)
      mesh.position.set(x + dx, y, z)
      root.add(mesh)
    }
    box(root, 18, 3, 18, x, 1.5, 110, stone)
    box(root, 15, 4, 15, x, 5, 110, 0x9f7e67)
    box(root, 17, 1.5, 17, x, 7.75, 110, stone)
    oval(0, 12.2, 109.4, 3.1, 3.5, 4.6)
    for (const dx of [-2.1, 2.1]) {
      oval(dx, 10.7, 107.7, 1.7, 2.5, 2.1)
      oval(dx, 11.2, 112.2, 1.15, 2.6, 1.25)
      oval(dx, 9.1, 113.2, 1.45, .8, 1.9)
    }
    oval(0, 15.6, 112.1, 3.25, 3.25, 2.9)
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5
      oval(Math.cos(a) * 2.65, 15.7 + Math.sin(a) * 2.65, 112.5, 1.05, 1.05, 1.15)
    }
    oval(0, 15.2, 114.5, 2.15, 1.55, 1.6)
    oval(0, 15.8, 115.8, .95, .65, .65, recess)
    for (const dx of [-1.55, 1.55]) {
      oval(dx, 16.45, 114.3, .52, .43, .45, recess)
      oval(dx * 1.25, 18.1, 112.5, .85, 1.0, .78)
    }
    const tailPath = new T.CatmullRomCurve3([
      new T.Vector3(x, 11.5, 106), new T.Vector3(x + 2.8, 13, 105),
      new T.Vector3(x + 3.1, 15, 107), new T.Vector3(x + 1.7, 15.3, 108)
    ])
    root.add(new T.Mesh(new T.TubeGeometry(tailPath, 12, .55, 6, false), makeMaterial(carved, { roughness: .94 })))
  }
  root.userData.detailSource = '依据公开形制资料建立的展示级结构模型'
  root.userData.referenceNotes = '57.5m 主阁、12m 两级台座、明三暗七、南北压江亭与挹翠亭'
  root.userData.referenceUrl = 'https://baike.so.com/doc/1818723-1923560.html'
  root.userData.precision = '展示级，待测绘控制点校准'
  mergeStaticLandmark(root)
  // The main entrance faces east and the north/south wings run along the river.
  root.rotation.y = Math.PI / 2
  return root
}

function makeShengjin() {
  const root = new T.Group()
  root.name = '绳金塔·七层砖塔细化'
  const brick = 0xb3a899
  const trim = 0x8b6554
  const red = 0x9a4438
  const roof = 0x354d50
  const stone = 0x999388
  const copper = 0xc59b4e
  const octagon = (top, bottom, h, y, color) => {
    const mesh = cylinder(root, top, bottom, h, 0, y, 0, color, 8)
    mesh.rotation.y = Math.PI / 8
    return mesh
  }
  // The masonry base and seven octagonal levels follow the published tower form.
  octagon(29, 33, 8, 4, stone)
  octagon(25, 29, 5, 10.5, trim)
  for (let level = 0; level < 7; level++) {
    const radius = 24 - level * 1.9
    const y = 13 + level * 22
    octagon(radius * .94, radius, 16, y + 8, brick)
    // Four true openings alternate with four blind niches on each level.
    for (let side = 0; side < 8; side++) {
      const a = side * Math.PI / 4
      const r = radius * .89
      const opening = box(root, 5.2 - level * .25, 9, 1.1, Math.sin(a) * r, y + 8, Math.cos(a) * r, side % 2 === level % 2 ? 0x353638 : 0x82776b)
      opening.rotation.y = a
    }
    octagon(radius * 1.13, radius * 1.13, 1.5, y + 16.5, red)
    // A shallow tiled frustum leaves the next storey unobstructed.
    octagon(radius * .79, radius * 1.19, 4.5, y + 19.5, roof)
  }
  octagon(7, 13, 7, 170, roof)
  cylinder(root, 2, 3, 8, 0, 177, 0, copper, 12)
  for (const [y, radius] of [[183, 4.4], [190, 3.3]]) {
    const gourd = new T.Mesh(new T.SphereGeometry(radius, 12, 8), makeMaterial(copper))
    gourd.position.y = y
    root.add(gourd)
  }
  cylinder(root, .5, 1.3, 7, 0, 195, 0, copper, 8)
  root.userData.detailSource = '依据公开七层砖塔形制建立的展示级结构模型'
  root.userData.referenceNotes = '50.86m、七层八面、朱栏青瓦、葫芦铜顶'
  root.userData.referenceUrl = 'https://baike.so.com/doc/6901593-7122297.html'
  root.userData.precision = '展示级，待测绘控制点校准'
  return root
}

function makeNanchangStar() {
  const root = new T.Group()
  const structure = new T.Group()
  structure.scale.setScalar(.1)
  root.add(structure)
  root.name = '南昌之星·153米摩天轮'
  const steel = 0x647f87
  const light = 0x4eb8d4
  const radius = 2125
  const centerY = 2220
  const wheel = new T.Mesh(new T.TorusGeometry(radius, 38, 12, 96), makeMaterial(steel, { roughness: .6, metalness: .55 }))
  wheel.position.y = centerY
  structure.add(wheel)
  const hub = cylinder(structure, 150, 150, 160, 0, centerY, 0, steel, 24, { metalness: .7 })
  hub.rotation.x = Math.PI / 2
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2
    strut(structure, [0, centerY, 0], [Math.sin(a) * radius, centerY + Math.cos(a) * radius, 0], 13, light)
  }
  // Twin A-frame legs and the compact base recall the riverside support visible
  // in the supplied aerial reference, without adding arbitrary nearby buildings.
  strut(structure, [-520, 0, -140], [-180, centerY, 0], 52, steel)
  strut(structure, [520, 0, -140], [180, centerY, 0], 52, steel)
  box(structure, 1280, 70, 520, 0, 35, -90, 0xa19c87)
  for (let i = 0; i < 60; i++) {
    const a = i / 60 * Math.PI * 2
    const pod = new T.Mesh(new T.SphereGeometry(54, 8, 6), makeMaterial(0xf0c47d, { roughness: .5, metalness: .1 }))
    pod.scale.set(.8, .8, .55)
    pod.position.set(Math.sin(a) * radius, centerY + Math.cos(a) * radius, 0)
    structure.add(pod)
  }
  root.userData.detailSource = '依据公开南昌之星参数建立的展示级结构模型'
  root.userData.referenceNotes = '总高160m、转盘直径153m、60个太空舱'
  root.userData.referenceUrl = 'https://baike.so.com/doc/30523314-32402839.html'
  root.userData.precision = '展示级，待测绘控制点校准'
  return root
}

function makeBayiTower() {
  const root = new T.Group()
  root.name = '八一南昌起义纪念塔·53.6米纪念塔'
  const stone = 0xb9b5a8
  const dark = 0x756f66
  // The stepped platform is 76 m wide. Raw model units map to 0.36 m each.
  for (let i = 0; i < 4; i++) box(root, 211 - i * 18, 2.5, 211 - i * 18, 0, 1.25 + i * 2.5, 0, stone)
  box(root, 104, 17, 86, 0, 18, 0, 0x9e9b92)
  box(root, 49, 104, 49, 0, 76, 0, stone)
  box(root, 54, 5, 54, 0, 128, 0, dark)
  // Abstract stone crown and the red flag relief mark the monument silhouette.
  box(root, 12, 18, 12, -6, 138, 0, dark)
  box(root, 28, 12, 4, 10, 137, 0, 0x9a3737)
  for (const x of [-35, 35]) box(root, 8, 45, 15, x, 34, 0, dark)
  // Narrow stone courses on the front distinguish the shaft from the plinth.
  for (let y = 36; y < 125; y += 8) {
    box(root, 46, .35, .7, 0, y, 24.6, 0x9d998e)
    box(root, 46, .35, .7, 0, y, -24.6, 0x9d998e)
  }
  root.userData.detailSource = '依据八一纪念塔公开建筑格局建立的展示级结构模型'
  root.userData.referenceNotes = '总高53.6m、长方体塔身、台基/塔座/塔身/塔顶四段结构'
  root.userData.referenceUrl = 'https://baike.so.com/doc/6324562-6538170.html'
  root.userData.precision = '展示级，待测绘控制点校准'
  return root
}

// A courtyard building in metres. The street elevation faces +Z.
function makeBayiMuseum() {
  const root = new T.Group()
  root.name = '南昌八一起义纪念馆·江西大旅社旧址'
  const wall = 0x88817a
  const stone = 0xa49b90
  const trim = 0x938a80
  const shadow = 0x665f58
  const frame = 0x963d39
  const glass = 0x36444a
  const floor = 4.3
  const ground = 5.3
  const roofY = ground + floor * 3

  // Four wings leave an open central courtyard.
  box(root, 48, .45, 25, 0, .225, 0, shadow)
  box(root, 48, roofY - .45, 6.2, 0, (roofY + .45) / 2, 9.4, wall)
  box(root, 48, roofY - .45, 5.8, 0, (roofY + .45) / 2, -9.6, wall)
  for (const x of [-21.4, 21.4]) {
    box(root, 5.2, roofY - .45, 13.2, x, (roofY + .45) / 2, 0, wall)
  }

  function arch(parent, x, y, z, radius, color, thickness = .09, flatten = .72) {
    const mesh = new T.Mesh(new T.TorusGeometry(radius, thickness, 6, 20, Math.PI), makeMaterial(color))
    mesh.scale.y = flatten
    mesh.position.set(x, y, z)
    parent.add(mesh)
  }
  function windowBay(parent, x, y, height, ornament = true) {
    const width = 1.55
    box(parent, width + .26, height + .23, .17, x, y, .08, shadow)
    box(parent, width, height, .12, x, y, .19, glass)
    for (const dx of [-width / 2, 0, width / 2]) {
      box(parent, .085, height, .12, x + dx, y, .28, frame)
    }
    for (let i = 0; i <= 4; i++) {
      box(parent, width + .08, .075, .12, x, y - height / 2 + height * i / 4, .28, frame)
    }
    box(parent, width + .55, .15, .42, x, y - height / 2 - .12, .14, stone)
    if (ornament) {
      const top = y + height / 2 + .1
      arch(parent, x, top, .19, 1.06, shadow, .12, .6)
      arch(parent, x, top + .08, .26, 1.04, stone, .075, .6)
      box(parent, .22, .28, .2, x, top + .62, .27, stone)
    }
  }
  function rail(parent, left, right, y, z) {
    const width = right - left
    if (width <= 0) return
    const x = (left + right) / 2
    box(parent, width, .17, .27, x, y + 1.04, z, stone)
    box(parent, width, .12, .24, x, y + .16, z, trim)
    const count = Math.max(1, Math.round(width / .48))
    for (let i = 0; i <= count; i++) {
      const px = left + width * i / count
      cylinder(parent, .07, .095, .8, px, y + .6, z, stone, 6)
    }
  }
  function facade(x, z, angle, length, bays, front = false) {
    const face = new T.Group()
    face.position.set(x, 0, z)
    face.rotation.y = angle
    root.add(face)
    const spacing = length / bays
    for (let i = 0; i < bays; i++) {
      const bx = -length / 2 + spacing * (i + .5)
      if (!(front && i === Math.floor(bays / 2))) windowBay(face, bx, 2.7, 3.05)
      for (let level = 0; level < 3; level++) {
        windowBay(face, bx, ground + level * floor + 2.1, 2.55)
      }
    }
    for (let i = 0; i <= bays; i++) {
      const px = -length / 2 + i * spacing
      box(face, .34, roofY - .55, .16, px, (roofY + .55) / 2, .06, trim)
    }
    for (let level = 0; level <= 3; level++) {
      const y = ground + level * floor
      box(face, length + .24, .24, .4, 0, y, .13, stone)
      box(face, length + .18, .1, .25, 0, y - .2, .1, shadow)
      if (front && level < 3) {
        box(face, length + .5, .22, 1.4, 0, y + .08, .64, trim)
        if (level === 0) {
          rail(face, -length / 2, -2.25, y + .18, 1.24)
          rail(face, 2.25, length / 2, y + .18, 1.24)
        } else rail(face, -length / 2, length / 2, y + .18, 1.24)
      }
    }
    return face
  }
  const front = facade(0, 12.5, 0, 48, 9, true)
  facade(0, -12.5, Math.PI, 48, 9)
  facade(24, 0, Math.PI / 2, 25, 5)
  facade(-24, 0, -Math.PI / 2, 25, 5)

  // The central entrance has a fanlight, stone arch and shallow steps.
  box(front, 3.1, 4.1, .2, 0, 2.35, .15, 0x343638)
  for (const x of [-1.8, 1.8]) {
    cylinder(front, .2, .23, 4.25, x, 2.38, .39, stone, 12)
    box(front, .55, .22, .55, x, 4.47, .39, stone)
  }
  const fanColors = [0x8eac94, 0x8275a3, 0xba877a, 0x80a895, 0xc1ae6d]
  for (let i = 0; i < fanColors.length; i++) {
    const fan = new T.Mesh(new T.CircleGeometry(1.53, 8, i * Math.PI / 5, Math.PI / 5), makeMaterial(fanColors[i]))
    fan.position.set(0, 4.42, .24)
    front.add(fan)
  }
  arch(front, 0, 4.42, .4, 1.83, stone, .2, 1)
  for (let i = 0; i < 3; i++) {
    box(front, 5.1 - i * .35, .15, 2.1 - i * .48, 0, .075 + i * .15, .9 - i * .22, stone)
  }

  // Roof parapet, triangular end pediments and the raised central roof room.
  rail(front, -23.7, -5.6, roofY + .12, .05)
  rail(front, 5.6, 23.7, roofY + .12, .05)
  for (const x of [-20.6, 20.6]) {
    const shape = new T.Shape()
    shape.moveTo(-2.4, 0)
    shape.lineTo(2.4, 0)
    shape.lineTo(0, 1.55)
    shape.closePath()
    const pediment = new T.Mesh(new T.ExtrudeGeometry(shape, { depth: .3, bevelEnabled: false }), makeMaterial(trim))
    pediment.position.set(x, roofY + .25, 12.25)
    root.add(pediment)
    const medallion = new T.Mesh(new T.SphereGeometry(.27, 10, 8), makeMaterial(stone))
    medallion.scale.z = .35
    medallion.position.set(x, roofY + .8, 12.62)
    root.add(medallion)
  }
  box(root, 10.5, 3.8, 4.5, 0, roofY + 1.9, 10.05, wall)
  box(root, 11.15, .28, 4.95, 0, roofY + 3.8, 10.05, stone)
  box(root, 7.8, .38, 3.6, 0, roofY + 4.12, 10.05, trim)
  for (const x of [-2.2, 0, 2.2]) windowBay(front, x, roofY + 1.95, 1.8, false)
  cylinder(root, .045, .07, 2.6, 0, roofY + 5.55, 10.05, shadow, 8)

  // Combine the static details by material to keep the city scene responsive.
  root.updateMatrixWorld(true)
  const batches = new Map()
  root.traverse(node => {
    if (!node.isMesh) return
    const material = node.material
    const key = material.color.getHex()
    if (!batches.has(key)) batches.set(key, [])
    const geometry = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone()
    geometry.applyMatrix4(node.matrixWorld)
    batches.get(key).push(geometry)
    node.geometry.dispose()
    material.dispose()
  })
  root.clear()
  for (const [color, geometries] of batches) {
    const geometry = mergeGeometries(geometries)
    for (const part of geometries) part.dispose()
    root.add(new T.Mesh(geometry, makeMaterial(color)))
  }
  root.userData.detailSource = '依据江西大旅社旧址公开照片和建筑资料建立的展示级模型'
  root.userData.referenceNotes = '四层灰色砖石立面、回字形院落、红窗、连续阳台、中央拱门和屋顶小楼。尺寸为展示估算，正面朝 +Z，单位米'
  root.userData.referenceUrl = 'https://news.cjn.cn/whpd/yw_19947/202311/W020231122501108504082.jpeg'
  root.userData.precision = '展示级，待测绘控制点校准'
  return root
}

export function createDetailedLandmark(placeOrId) {
  const id = typeof placeOrId === 'string' ? placeOrId : placeOrId?.id
  if (id === 'jiangxi-museum') return finishLandmark(createJiangxiMuseum())
  if (id === 'wanshougong') return finishLandmark(createWanshougong())
  const model = id === 'tengwang' || id === 'wangteng-park' ? makeTengwang()
    : id === 'shengjin' ? makeShengjin()
    : id === 'nanchang-star' ? makeNanchangStar()
    : id === 'bayi-square' ? makeBayiTower()
    : id === 'bayi-museum' ? makeBayiMuseum() : null
  return model ? finishLandmark(model) : null
}

export { makeShengjin, makeTengwang }
