import * as T from 'three'

// Landmark geometry is kept self-contained for later replacement by measured assets.
export const DETAILED_LANDMARK_IDS = ['tengwang', 'shengjin']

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

function hipRoof(root, width, depth, y, rise, color, overhang = 0) {
  const w = width / 2 + overhang
  const d = depth / 2 + overhang
  const ridge = Math.max(10, width * .24)
  const vertices = new Float32Array([
    -w, y, -d, w, y, -d, w, y, d, -w, y, d,
    -ridge, y + rise, 0, ridge, y + rise, 0
  ])
  const indices = [0, 1, 5, 0, 5, 4, 1, 2, 5, 2, 4, 5, 2, 3, 4, 3, 0, 4]
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mesh = new T.Mesh(geometry, makeMaterial(color, { roughness: .9, side: T.DoubleSide }))
  root.add(mesh)
  return mesh
}

function eave(root, width, depth, y, color) {
  box(root, width, 2.4, depth, 0, y, 0, color, { roughness: .9 })
  // Small raised corner ends give the roof the characteristic lifted Chinese
  // eave silhouette at overview distance.
  for (const x of [-width / 2, width / 2]) {
    for (const z of [-depth / 2, depth / 2]) {
      const tip = cylinder(root, 1.7, 2.4, 8, x, y + 3.5, z, color, 8)
      tip.rotation.z = Math.PI / 2
    }
  }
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

function makeTengwang() {
  const root = new T.Group()
  root.name = '滕王阁·实景结构细化'
  const red = 0xb84f3f
  const darkRed = 0x8b3931
  const roof = 0x314d4b
  const gold = 0xd8a75b
  const stone = 0xb58a69

  box(root, 166, 8, 126, 0, 4, 0, stone)
  box(root, 132, 10, 94, 0, 13, 0, 0x9d5b45)
  // Front stairs and side terraces establish the broad river-facing podium.
  for (let i = 0; i < 4; i++) {
    box(root, 74 + i * 14, 3, 12, 0, 2 + i * 2, 69 - i * 9, stone)
  }
  for (const x of [-58, 58]) box(root, 20, 7, 74, x, 16, 0, stone)

  const floors = [
    { y: 22, width: 112, depth: 78, height: 20 },
    { y: 43, width: 104, depth: 72, height: 20 },
    { y: 64, width: 96, depth: 66, height: 20 },
    { y: 85, width: 86, depth: 60, height: 20 }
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
      box(root, 12, 11, 1.1, x, level.y + 2, -level.depth / 2 - .7, 0x302f2a)
      box(root, 12, 11, 1.1, x, level.y + 2, level.depth / 2 + .7, 0x302f2a)
    }
    for (const z of [-level.depth * .28, 0, level.depth * .28]) {
      for (const x of [-level.width / 2 - .7, level.width / 2 + .7]) {
        box(root, 1.1, 11, 10, x, level.y + 2, z, 0x302f2a)
        box(root, 1.5, 11, 1.2, x, level.y + 2, z, gold)
      }
    }
    eave(root, level.width + 16, level.depth + 14, level.y + level.height / 2 + 1, gold)
    hipRoof(root, level.width + 25, level.depth + 23, level.y + level.height / 2 + 3, 13, roof, 0)
    balustrade(root, level.width + 7, level.depth + 5, level.y - level.height / 2 + 2)
  }

  // Side wings and the upper central ridge make the silhouette closer to the
  // photographed pavilion than a stack of generic boxes.
  for (const x of [-67, 67]) {
    const wing = new T.Group()
    wing.position.x = x
    root.add(wing)
    box(wing, 30, 28, 58, 0, 29, 0, darkRed)
    eave(wing, 38, 67, 45, gold)
    hipRoof(wing, 44, 72, 47, 12, roof)
    for (const z of [-20, 20]) cylinder(wing, 2.7, 3.2, 28, 0, 29, z, red, 10)
    for (const side of [-1, 1]) {
      for (const z of [-18, 0, 18]) {
        box(wing, 1.2, 15, 10, side * 15.5, 30, z, 0x302f2a)
        box(wing, 1.5, 15, 1.2, side * 16, 30, z, gold)
      }
    }
  }
  box(root, 42, 12, 35, 0, 110, 0, red)
  eave(root, 58, 48, 118, gold)
  hipRoof(root, 68, 58, 120, 22, roof)
  cylinder(root, 2.2, 2.8, 30, 0, 139, 0, gold, 10)
  const finial = new T.Mesh(new T.ConeGeometry(7, 16, 8), makeMaterial(gold))
  finial.position.set(0, 162, 0)
  root.add(finial)
  root.userData.detailSource = '依据公开形制资料建立的展示级结构模型'
  root.userData.precision = '展示级，待测绘控制点校准'
  return root
}

function makeShengjin() {
  const root = new T.Group()
  root.name = '绳金塔·七层砖塔细化'
  const brick = 0xb96d48
  const brickDark = 0x8f4d3e
  const roof = 0x3e5b55
  const stone = 0xc5a276
  box(root, 88, 7, 88, 0, 3.5, 0, stone)
  box(root, 72, 7, 72, 0, 10, 0, 0x9d6b4e)
  for (let i = 0; i < 3; i++) box(root, 62 - i * 8, 3, 14, 0, 14 + i * 3, 44 - i * 7, stone)

  const levels = 7
  for (let level = 0; level < levels; level++) {
    const radius = 25 - level * 2.1
    const y = 20 + level * 15
    const body = cylinder(root, radius * .88, radius, 14, 0, y + 7, 0, level % 2 ? brick : brickDark, 8)
    body.rotation.y = Math.PI / 8
    const ledge = cylinder(root, radius * 1.14, radius * 1.14, 2.2, 0, y + 14.5, 0, stone, 8)
    ledge.rotation.y = Math.PI / 8
    const cap = new T.Mesh(new T.ConeGeometry(radius * 1.15, 7, 8), makeMaterial(roof, { roughness: .92 }))
    cap.rotation.y = Math.PI / 8
    cap.position.y = y + 19
    root.add(cap)
    // Eight dark openings communicate the window rhythm seen on the brickwork.
    for (let side = 0; side < 8; side++) {
      const a = side / 8 * Math.PI * 2 + Math.PI / 8
      const opening = box(root, 3.2, 6.5, 1.2, Math.cos(a) * radius * .9, y + 7, Math.sin(a) * radius * .9, 0x332d29)
      opening.rotation.y = -a
    }
  }
  cylinder(root, 1.9, 2.6, 42, 0, 20 + levels * 15 + 30, 0, stone, 10)
  const lotus = new T.Mesh(new T.SphereGeometry(7, 12, 6), makeMaterial(0xd7b35f))
  lotus.scale.y = .6
  lotus.position.y = 20 + levels * 15 + 54
  root.add(lotus)
  cylinder(root, .7, 1.1, 30, 0, lotus.position.y + 20, 0, 0xd6b46b, 8)
  const finial = new T.Mesh(new T.ConeGeometry(4.5, 14, 8), makeMaterial(0xd6b46b))
  finial.position.y = lotus.position.y + 42
  root.add(finial)
  // Low perimeter wall and gate anchor the tower in its historic street block.
  box(root, 118, 5, 5, 0, 10, -59, brickDark)
  box(root, 118, 5, 5, 0, 10, 59, brickDark)
  box(root, 5, 5, 118, -59, 10, 0, brickDark)
  box(root, 5, 5, 118, 59, 10, 0, brickDark)
  box(root, 24, 26, 8, 0, 23, 59, brick)
  root.userData.detailSource = '依据公开七层砖塔形制建立的展示级结构模型'
  root.userData.precision = '展示级，待测绘控制点校准'
  return root
}

export function createDetailedLandmark(placeOrId) {
  const id = typeof placeOrId === 'string' ? placeOrId : placeOrId?.id
  if (id === 'tengwang' || id === 'wangteng-park') return makeTengwang()
  if (id === 'shengjin') return makeShengjin()
  return null
}

export { makeShengjin, makeTengwang }
