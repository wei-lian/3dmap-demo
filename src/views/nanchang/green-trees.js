import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { insideLandmarkObstacles } from './landmark-collision.js'

// The input positions are illustrative samples inside mapped landcover, not
// surveyed individual trees. Coordinates in the file are local metres.
const CELL = 20
const RADIUS = 55
const MAX_TREES = 1800
const COLORS = [0x527f46, 0x628b4d, 0x729650, 0x487747, 0x829b5c]

// Each crown is a single shared mesh made from overlapping, unequal foliage
// clusters. Vertex tones darken the undersides and separate adjacent clusters.
const CROWN_CLUSTERS = [
  [
    [0, .27, 0, .62, .69, .60], [-.55, -.02, .13, .48, .55, .47],
    [.52, .02, -.12, .48, .57, .49], [.08, -.15, .54, .48, .53, .43],
    [-.12, -.02, -.56, .46, .56, .45], [.36, .45, .18, .39, .48, .40]
  ],
  [
    [0, .39, 0, .49, .68, .48], [-.34, -.03, .17, .42, .57, .40],
    [.36, -.13, -.10, .43, .51, .42], [.03, -.36, .31, .42, .42, .39],
    [-.06, .01, -.40, .37, .52, .38], [.15, .64, -.14, .34, .40, .35]
  ],
  [
    [-.06, .25, .02, .62, .56, .56], [-.61, .01, -.03, .46, .43, .44],
    [.57, -.07, .11, .48, .47, .48], [.10, -.17, .52, .48, .43, .44],
    [-.18, .04, -.52, .47, .47, .46], [.33, .30, -.26, .40, .45, .41],
    [-.38, .25, .30, .37, .42, .39]
  ]
]

export function createCrownGeometry(variant) {
  const pieces = CROWN_CLUSTERS[variant].map(([x, y, z, sx, sy, sz], index) => {
    const piece = new T.IcosahedronGeometry(1, 0)
    piece.rotateY(index * 1.91 + variant * .7)
    piece.rotateZ((index % 3 - 1) * .19)
    piece.scale(sx, sy, sz)
    piece.translate(x, y, z)
    const position = piece.getAttribute('position')
    const colors = []
    for (let i = 0; i < position.count; i++) {
      const tone = T.MathUtils.clamp(.79 + position.getY(i) * .19 + (index % 3) * .035, .58, 1.04)
      colors.push(tone, tone, tone * .96)
    }
    piece.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    return piece
  })
  const geometry = mergeGeometries(pieces)
  pieces.forEach(piece => piece.dispose())
  return geometry
}

export function indexGreenTrees(rows) {
  const cells = new Map()
  for (const [mx, mz, seed] of rows) {
    if (![mx, mz, seed].every(Number.isFinite)) continue
    const x = mx * .1, z = mz * .1
    const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`
    if (!cells.has(key)) cells.set(key, [])
    cells.get(key).push({ x, z, seed })
  }
  return cells
}

export function nearbyGreenTrees(cells, x, z, obstacles = [], radius = RADIUS, limit = MAX_TREES, margin = .32) {
  const candidates = []
  for (let cz = Math.floor((z - radius) / CELL); cz <= Math.floor((z + radius) / CELL); cz++) {
    for (let cx = Math.floor((x - radius) / CELL); cx <= Math.floor((x + radius) / CELL); cx++) {
      for (const tree of cells.get(`${cx},${cz}`) || []) {
        const distance = (tree.x - x) ** 2 + (tree.z - z) ** 2
        if (distance <= radius ** 2 && !insideLandmarkObstacles(obstacles, tree.x, tree.z, margin)) {
          candidates.push({ ...tree, distance })
        }
      }
    }
  }
  return candidates.sort((a, b) => a.distance - b.distance).slice(0, limit)
}

export function createGreenTrees(heightAt) {
  const root = new T.Group()
  root.name = '南昌绿地示意树木'
  const materials = [
    new T.MeshLambertMaterial({ color: 0x796349 }),
    new T.MeshLambertMaterial({ color: 0xffffff, flatShading: true, vertexColors: true })
  ]
  const geometries = [
    new T.CylinderGeometry(.65, 1, 1, 6),
    ...CROWN_CLUSTERS.map((_, index) => createCrownGeometry(index))
  ]
  const trunks = new T.InstancedMesh(geometries[0], materials[0], MAX_TREES)
  const crowns = geometries.slice(1).map(geometry => new T.InstancedMesh(geometry, materials[1], MAX_TREES))
  const meshes = [trunks, ...crowns]
  for (const mesh of meshes) {
    mesh.count = 0
    mesh.frustumCulled = false
    root.add(mesh)
  }
  const controller = new AbortController()
  const dummy = new T.Object3D()
  const tint = new T.Color()
  let cells = null, last = null, disposed = false

  async function load() {
    try {
      const response = await fetch('/nanchang/illustrative-trees.json', { signal: controller.signal })
      if (!response.ok) throw new Error(`树木数据 ${response.status}`)
      const rows = await response.json()
      if (!disposed) { cells = indexGreenTrees(rows); last = null }
    } catch (error) {
      if (!disposed) console.warn('南昌绿地树木暂不可用', error)
    }
  }

  function update(x, z, distance = 0, obstacles = []) {
    if (!cells || !Number.isFinite(x + z + distance) || distance > 90) {
      meshes.forEach(mesh => { mesh.visible = false })
      return
    }
    meshes.forEach(mesh => { mesh.visible = true })
    if (last && last.obstacles === obstacles && Math.hypot(x - last.x, z - last.z) < 3) return
    // Leave the immediate surroundings of landmark models open for views.
    const trees = nearbyGreenTrees(cells, x, z, obstacles, RADIUS, MAX_TREES, 1.1)
    let count = 0
    const crownCounts = crowns.map(() => 0)
    for (const tree of trees) {
      const base = heightAt(tree.x, tree.z)
      if (base == null || !Number.isFinite(base)) continue
      const seed = tree.seed
      const variant = seed % crowns.length
      const height = .55 + (seed % 29) / 100 + (variant === 1 ? .13 : 0)
      const radius = (.21 + (seed % 17) / 100) * (variant === 1 ? .82 : variant === 2 ? 1.12 : 1)
      const angle = seed * 2.39996
      dummy.rotation.set(0, angle, 0)
      dummy.position.set(tree.x, base + height * .25, tree.z)
      dummy.scale.set(.023, height * .5, .023)
      dummy.updateMatrix(); trunks.setMatrixAt(count, dummy.matrix)
      dummy.position.set(tree.x, base + height * .68, tree.z)
      dummy.scale.set(radius, height * .40, radius * .92)
      dummy.updateMatrix()
      const crown = crowns[variant], crownIndex = crownCounts[variant]++
      crown.setMatrixAt(crownIndex, dummy.matrix)
      tint.setHex(COLORS[seed % COLORS.length])
      crown.setColorAt(crownIndex, tint)
      count++
    }
    trunks.count = count
    crowns.forEach((mesh, index) => { mesh.count = crownCounts[index] })
    for (const mesh of meshes) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    last = { x, z, obstacles }
  }

  function dispose() {
    disposed = true
    controller.abort()
    for (const geometry of geometries) geometry.dispose()
    for (const material of materials) material.dispose()
    for (const mesh of meshes) mesh.dispose()
    cells = last = null
  }
  return { root, load, update, dispose }
}
