import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { insideLandmarkObstacles } from './landmark-collision.js'
import { furniturePrototype } from '../city-life/street-furniture.js'
import { loadCampusCityKit } from '../city-life/campus-kit.js'

// The input positions are illustrative samples inside mapped landcover, not
// surveyed individual trees. Coordinates in the file are local metres.
const CELL = 20
const RADIUS = 55
const MAX_TREES = 1800
const FAR_CELL = 240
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
  let id = 0
  for (const [mx, mz, seed] of rows) {
    if (![mx, mz, seed].every(Number.isFinite)) continue
    const x = mx * .1, z = mz * .1
    const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`
    if (!cells.has(key)) cells.set(key, [])
    cells.get(key).push({ x, z, seed, id: id++ })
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

export function createGreenTrees(heightAt, { loadKit = loadCampusCityKit } = {}) {
  const root = new T.Group()
  root.name = '南昌绿地示意树木'
  const materials = [
    new T.MeshLambertMaterial({ color: 0x796349 }),
    new T.MeshLambertMaterial({ color: 0xffffff, flatShading: true, vertexColors: true })
  ]
  const geometries = [
    new T.CylinderGeometry(.65, 1, 1, 6),
    ...CROWN_CLUSTERS.map((_, index) => createCrownGeometry(index)),
    new T.OctahedronGeometry(1, 0), furniturePrototype('lamp')
  ]
  // The distant crown shares the same vertex-colour material as the detailed crowns.
  const farPosition = geometries[4].getAttribute('position')
  const farColors = []
  for (let i = 0; i < farPosition.count; i++) {
    const tone = .85 + farPosition.getY(i) * .12
    farColors.push(tone, tone, tone * .96)
  }
  geometries[4].setAttribute('color', new T.Float32BufferAttribute(farColors, 3))
  const trunks = new T.InstancedMesh(geometries[0], materials[0], MAX_TREES)
  const crowns = geometries.slice(1, 4).map(geometry => new T.InstancedMesh(geometry, materials[1], MAX_TREES))
  const meshes = [trunks, ...crowns]
  for (const mesh of meshes) {
    mesh.count = 0
    mesh.frustumCulled = false
    root.add(mesh)
  }
  const farRoot = new T.Group()
  farRoot.name = '南昌绿化远景'
  root.add(farRoot)
  const lamps = new T.InstancedMesh(geometries[5], materials[1], 900)
  lamps.name = '南昌沿街路灯'
  lamps.count = 0
  lamps.frustumCulled = false
  root.add(lamps)
  const campusRoot = new T.Group()
  campusRoot.name = '智慧园区树木与路灯'
  root.add(campusRoot)
  const controller = new AbortController()
  const dummy = new T.Object3D()
  const tint = new T.Color()
  const campusBatches = new Map()
  let kit = null
  let cells = null, lampCells = null, last = null, disposed = false
  const farCells = new Map()
  let previousNear = new Map(), farReady = false, previousObstacles, previousObstacleCount

  const farKey = tree => `${Math.floor(tree.x / FAR_CELL)},${Math.floor(tree.z / FAR_CELL)}`

  function hasTreeNear(x, z, radius = .14) {
    if (!cells || ![x, z, radius].every(Number.isFinite)) return false
    for (let cz = Math.floor((z-radius)/CELL); cz <= Math.floor((z+radius)/CELL); cz++) {
      for (let cx = Math.floor((x-radius)/CELL); cx <= Math.floor((x+radius)/CELL); cx++) {
        for (const tree of cells.get(`${cx},${cz}`) || []) {
          if ((tree.x-x)**2 + (tree.z-z)**2 <= radius**2) return true
        }
      }
    }
    return false
  }

  function prepareCampus(loaded) {
    kit = loaded
    if (!kit) return
    for (const name of ['camphor', 'ginkgo', 'cedar', 'lantern']) {
      const asset = kit.get(name), size = asset.bounds.getSize(new T.Vector3())
      const center = asset.bounds.getCenter(new T.Vector3())
      center.y = asset.bounds.min.y
      // The lantern's pole is at the model origin; its arm extends towards +Z.
      if (name === 'lantern') { center.x = 0; center.z = 0 }
      const parts = asset.parts.map(({ geometry }) => {
        // Sharing the existing material also preserves the street-window mask.
        const mesh = new T.InstancedMesh(geometry, materials[1], name === 'lantern' ? 300 : 450)
        mesh.name = name
        mesh.count = 0
        mesh.frustumCulled = false
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        campusRoot.add(mesh)
        return mesh
      })
      campusBatches.set(name, { size, center, parts, count: 0, capacity: name === 'lantern' ? 300 : 450 })
    }
  }

  function campusInstance(name, x, y, z, angle, sx, sy, sz) {
    const batch = campusBatches.get(name)
    if (!batch || batch.count >= batch.capacity) return false
    const c = Math.cos(angle), s = Math.sin(angle)
    const ox = batch.center.x * sx, oz = batch.center.z * sz
    dummy.rotation.set(0, angle, 0)
    dummy.scale.set(sx, sy, sz)
    dummy.position.set(x - (ox*c + oz*s), y - batch.center.y*sy, z - (-ox*s + oz*c))
    dummy.updateMatrix()
    for (const mesh of batch.parts) mesh.setMatrixAt(batch.count, dummy.matrix)
    batch.count++
    return true
  }

  function indexFarTrees() {
    for (const rows of cells.values()) for (const tree of rows) {
      const key = farKey(tree)
      if (!farCells.has(key)) farCells.set(key, { rows: [], mesh: null })
      farCells.get(key).rows.push(tree)
    }
  }

  function refreshFar(key, near, obstacles) {
    const cell = farCells.get(key)
    if (!cell) return
    if (!cell.mesh) {
      cell.mesh = new T.InstancedMesh(geometries[4], materials[1], cell.rows.length)
      cell.mesh.name = '绿化远景'
      farRoot.add(cell.mesh)
    }
    const mesh = cell.mesh
    let count = 0
    for (const tree of cell.rows) {
      if (near.has(tree.id) || insideLandmarkObstacles(obstacles, tree.x, tree.z, 1.1)) continue
      const base = tree.base ??= heightAt(tree.x, tree.z)
      if (base == null || !Number.isFinite(base)) continue
      const seed = tree.seed, variant = seed % 3
      const height = .55 + (seed % 29) / 100 + (variant === 1 ? .13 : 0)
      const radius = (.21 + (seed % 17) / 100) * (variant === 1 ? .82 : variant === 2 ? 1.12 : 1)
      dummy.rotation.set(0, seed * 2.39996, 0)
      dummy.position.set(tree.x, base + height * .68, tree.z)
      dummy.scale.set(radius, height * .4, radius * .92)
      dummy.updateMatrix()
      mesh.setMatrixAt(count, dummy.matrix)
      mesh.setColorAt(count++, tint.setHex(COLORS[seed % COLORS.length]))
    }
    mesh.count = count
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }

  async function load() {
    try {
      const read = async path => {
        const response = await fetch(path, { signal: controller.signal })
        if (!response.ok) throw new Error(`绿化数据 ${response.status}`)
        return response.json()
      }
      const [rows, amenities] = await Promise.all([
        read('/nanchang/illustrative-trees.json'),
        read('/nanchang/street-amenities.json').catch(error => {
          if (!disposed) console.warn('南昌街道设施数据暂不可用', error)
          return null
        })
      ])
      if (!disposed) {
        cells = indexGreenTrees([...rows, ...(amenities?.trees || [])])
        lampCells = indexGreenTrees(amenities?.lamps || [])
        indexFarTrees()
        last = null
      }
      try {
        const loaded = await loadKit(controller.signal)
        if (disposed) loaded?.dispose()
        else { prepareCampus(loaded); last = null }
      } catch (error) {
        if (!disposed) console.warn('南昌园区模型不可用，使用本地树木和路灯', error)
      }
    } catch (error) {
      if (!disposed) console.warn('南昌绿地树木暂不可用', error)
    }
  }

  function update(x, z, distance = 0, obstacles = []) {
    if (!cells || !Number.isFinite(x + z + distance)) {
      meshes.forEach(mesh => { mesh.visible = false })
      farRoot.visible = false
      lamps.visible = false
      campusRoot.visible = false
      return
    }
    const detailed = distance < 90
    farRoot.visible = true
    lamps.visible = detailed
    campusRoot.visible = detailed
    meshes.forEach(mesh => { mesh.visible = detailed })
    if (last && last.obstacles === obstacles && last.obstacleCount === obstacles.length && last.detailed === detailed
      && Math.hypot(x - last.x, z - last.z) < 3) return
    const trees = detailed ? nearbyGreenTrees(cells, x, z, obstacles, RADIUS, MAX_TREES, 1.1) : []
    const near = new Map(trees.map(tree => [tree.id, tree]))
    const obstaclesChanged = previousObstacles !== obstacles || previousObstacleCount !== obstacles.length
    if (!farReady || obstaclesChanged) {
      for (const key of farCells.keys()) refreshFar(key, near, obstacles)
      farReady = true
    } else {
      const affected = new Set()
      for (const [id, tree] of previousNear) if (!near.has(id)) affected.add(farKey(tree))
      for (const [id, tree] of near) if (!previousNear.has(id)) affected.add(farKey(tree))
      for (const key of affected) refreshFar(key, near, obstacles)
    }
    previousNear = near
    previousObstacles = obstacles
    previousObstacleCount = obstacles.length
    let count = 0
    const crownCounts = crowns.map(() => 0)
    for (const batch of campusBatches.values()) batch.count = 0
    for (const tree of trees) {
      const base = heightAt(tree.x, tree.z)
      if (base == null || !Number.isFinite(base)) continue
      const seed = tree.seed
      const variant = seed % crowns.length
      const height = .55 + (seed % 29) / 100 + (variant === 1 ? .13 : 0)
      const radius = (.21 + (seed % 17) / 100) * (variant === 1 ? .82 : variant === 2 ? 1.12 : 1)
      const angle = seed * 2.39996
      const name = ['camphor', 'ginkgo', 'cedar'][variant]
      const batch = campusBatches.get(name)
      if (batch && seed % 4 === 0 && tree.distance < 22 ** 2 && campusInstance(name,
        tree.x, base, tree.z, angle, radius*2/batch.size.x, height/batch.size.y, radius*1.84/batch.size.z)) continue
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
    let lampCount = 0
    if (detailed) for (const lamp of nearbyGreenTrees(lampCells, x, z, obstacles, 50, 900, .12)) {
      const base = heightAt(lamp.x, lamp.z)
      if (base == null || !Number.isFinite(base)) continue
      const lantern = campusBatches.get('lantern')
      if (lantern && lamp.id % 3 === 0 && lamp.distance < 24 ** 2) {
        const scale = .714 / lantern.size.y
        if (campusInstance('lantern', lamp.x, base, lamp.z, lamp.seed, scale, scale, scale)) continue
      }
      dummy.rotation.set(0, lamp.seed, 0)
      dummy.position.set(lamp.x, base, lamp.z)
      dummy.scale.setScalar(.1)
      dummy.updateMatrix()
      lamps.setMatrixAt(lampCount++, dummy.matrix)
    }
    lamps.count = lampCount
    lamps.instanceMatrix.needsUpdate = true
    for (const batch of campusBatches.values()) for (const mesh of batch.parts) {
      mesh.count = batch.count
      mesh.instanceMatrix.needsUpdate = true
    }
    last = { x, z, obstacles, obstacleCount: obstacles.length, detailed }
  }

  function dispose() {
    disposed = true
    controller.abort()
    for (const geometry of geometries) geometry.dispose()
    for (const material of materials) material.dispose()
    for (const mesh of [...meshes, lamps]) mesh.dispose()
    for (const cell of farCells.values()) cell.mesh?.dispose()
    for (const batch of campusBatches.values()) for (const mesh of batch.parts) mesh.dispose()
    campusBatches.clear()
    kit?.dispose()
    farCells.clear()
    cells = lampCells = last = null
  }
  return { root, load, update, dispose, hasTreeNear, getKit: () => kit }
}
