import * as T from 'three'

// 街边设施使用米制坐标。路段输入与绍兴街道规划的路段字段一致。
const CELL = 160
const KINDS = ['lamp', 'bench', 'bin', 'rail']

function hash(x, z, salt = 0) {
  let n = Math.imul(Math.round(x * 10), 73856093) ^ Math.imul(Math.round(z * 10), 19349663) ^ salt
  n = Math.imul(n ^ n >>> 16, 0x45d9f3b)
  return (n ^ n >>> 16) >>> 0
}

// 将少量基本几何合并为每类设施一个可实例化的模型。
export function furniturePrototype(kind) {
  const positions = [], normals = [], colors = [], color = new T.Color()
  const metal = 0x495959, edge = 0x71817d, wood = 0x9a6840
  function add(geometry, ink, x, y, z, rx = 0, ry = 0, rz = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    const matrix = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz))
    matrix.setPosition(x, y, z)
    g.applyMatrix4(matrix)
    const p = g.getAttribute('position'), n = g.getAttribute('normal')
    color.setHex(ink)
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i))
      normals.push(n.getX(i), n.getY(i), n.getZ(i))
      colors.push(color.r, color.g, color.b)
    }
    if (g !== geometry) g.dispose()
    geometry.dispose()
  }
  const box = (w, h, d, ink, x, y, z, rx = 0, ry = 0, rz = 0) =>
    add(new T.BoxGeometry(w, h, d), ink, x, y, z, rx, ry, rz)
  const pole = (top, bottom, h, ink, x, y, z, rx = 0, rz = 0) =>
    add(new T.CylinderGeometry(top, bottom, h, 8), ink, x, y, z, rx, 0, rz)
  if (kind === 'lamp') {
    box(.38, .14, .38, 0x888781, 0, .07, 0)
    pole(.11, .15, .48, metal, 0, .36, 0)
    pole(.055, .085, 6.6, metal, 0, 3.82, 0)
    pole(.045, .055, 1.25, edge, 0, 7.10, .55, Math.PI / 2)
    box(.34, .16, .72, metal, 0, 7.14, 1.18)
    box(.25, .035, .54, 0xe6d9b2, 0, 7.05, 1.18)
  } else if (kind === 'bench') {
    for (const x of [-.65, .65]) {
      box(.12, .42, .48, metal, x, .21, 0)
      box(.07, .56, .07, metal, x, .63, -.23)
    }
    for (let i = 0; i < 4; i++) box(1.75, .07, .105, wood, 0, .46, -.18 + i * .12)
    for (let i = 0; i < 2; i++) box(1.75, .12, .06, wood, 0, .68 + i * .17, -.24)
  } else if (kind === 'bin') {
    pole(.24, .22, .73, 0x527369, 0, .39, 0)
    pole(.26, .26, .10, metal, 0, .78, 0)
    box(.24, .025, .09, 0x293a38, 0, .836, 0)
    pole(.23, .23, .06, edge, 0, .03, 0)
  } else if (kind === 'rail') {
    for (const x of [-1.4, 0, 1.4]) {
      box(.19, .08, .19, 0x82847e, x, .04, 0)
      pole(.045, .055, 1.0, metal, x, .54, 0)
    }
    box(2.88, .075, .075, edge, 0, 1.03, 0)
    box(2.88, .055, .055, metal, 0, .52, 0)
  } else throw new Error(`未知街边设施 ${kind}`)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  return geometry
}

function pointInRing(ring, x, z) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j]
    if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside
  }
  return inside
}

function touchesRing(ring, x, z, radius) {
  if (pointInRing(ring, x, z)) return true
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[j], [bx, bz] = ring[i], dx = bx - ax, dz = bz - az
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
    if (Math.hypot(x - ax - t * dx, z - az - t * dz) < radius) return true
  }
  return false
}

function normaliseRing(value, minimum = 3) {
  if (!Array.isArray(value)) return null
  const ring = Array.isArray(value[0]) ? value : Array.from({ length: Math.floor(value.length / 2) }, (_, i) => [Number(value[i * 2]), Number(value[i * 2 + 1])])
  return ring.length >= minimum && ring.every(p => Number.isFinite(p[0]) && Number.isFinite(p[1])) ? ring : null
}

function roadPath(road) {
  if (Array.isArray(road?.path)) return normaliseRing(road.path, 2)
  if (Array.isArray(road) && road.length >= 4) return normaliseRing(road, 2)
  if ([road?.ax, road?.az, road?.bx, road?.bz].every(Number.isFinite)) return [[road.ax, road.az], [road.bx, road.bz]]
  return null
}

/**
 * Build sparse, deterministic street furniture beside mapped roads.
 * `roads` accepts `{ path: [[x,z], ...], rank, halfWidth }` or the existing
 * `{ ax, az, bx, bz, rank, halfWidth }` street segment shape. `buildings` and
 * `greenAreas` accept footprint rings or flat coordinate arrays. Coordinates
 * are metres in the same local frame as the Nanchang and Shaoxing atlases.
 */
export function createStreetFurniture({ roads = [], buildings = [], greenAreas = [], heightAt = () => 0, blocked = () => false, kinds = ['bench', 'bin', 'rail'], limit = Infinity } = {}) {
  const root = new T.Group()
  root.name = '街边公共设施'
  const rings = [...buildings, ...greenAreas].map(value => normaliseRing(value)).filter(Boolean)
  const index = new Map(), placed = new Map()
  const key = (x, z) => `${Math.floor(x / CELL)}:${Math.floor(z / CELL)}`
  for (const ring of rings) {
    const xs = ring.map(p => p[0]), zs = ring.map(p => p[1])
    const loX = Math.floor(Math.min(...xs) / CELL), hiX = Math.floor(Math.max(...xs) / CELL)
    const loZ = Math.floor(Math.min(...zs) / CELL), hiZ = Math.floor(Math.max(...zs) / CELL)
    for (let ix = loX; ix <= hiX; ix++) for (let iz = loZ; iz <= hiZ; iz++) {
      const id = `${ix}:${iz}`
      if (!index.has(id)) index.set(id, [])
      index.get(id).push(ring)
    }
  }
  const segments = []
  for (const road of roads) {
    const path = roadPath(road)
    if (!path) continue
    const rank = Number(road?.rank ?? road?.kind ?? 4)
    const half = Math.max(.8, Number(road?.halfWidth ?? road?.half ?? ({ 1: 13, 2: 11, 3: 8, 4: 6, 5: 4 }[rank] || 4)))
    for (let i = 1; i < path.length; i++) segments.push({ road, rank, half, a: path[i - 1], b: path[i] })
  }
  const roadIndex = new Map()
  for (const s of segments) {
    const [ax, az] = s.a, [bx, bz] = s.b, pad = s.half + 2
    for (let ix = Math.floor((Math.min(ax, bx) - pad) / CELL); ix <= Math.floor((Math.max(ax, bx) + pad) / CELL); ix++) {
      for (let iz = Math.floor((Math.min(az, bz) - pad) / CELL); iz <= Math.floor((Math.max(az, bz) + pad) / CELL); iz++) {
        const id = `${ix}:${iz}`
        if (!roadIndex.has(id)) roadIndex.set(id, [])
        roadIndex.get(id).push(s)
      }
    }
  }
  function inRoad(x, z, clearance, own) {
    return (roadIndex.get(key(x, z)) || []).some(s => {
      if (s === own) return false
      const [ax, az] = s.a, [bx, bz] = s.b, dx = bx - ax, dz = bz - az
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
      return Math.hypot(x - ax - t * dx, z - az - t * dz) < s.half + clearance
    })
  }
  const points = []
  const byKind = new Map(KINDS.map(kind => [kind, []]))
  const spacing = { bin: 34 }
  const enabled = new Set(kinds.filter(kind => KINDS.includes(kind)))
  const add = (kind, x, z, angle, road) => {
    if (!enabled.has(kind) || Math.hypot(x, z) > limit) return
    const clearance = kind === 'rail' ? 1.1 : kind === 'bench' ? 1.4 : .75
    const touched = new Set()
    for (let ix = Math.floor((x - clearance) / CELL); ix <= Math.floor((x + clearance) / CELL); ix++) {
      for (let iz = Math.floor((z - clearance) / CELL); iz <= Math.floor((z + clearance) / CELL); iz++) {
        for (const ring of index.get(`${ix}:${iz}`) || []) touched.add(ring)
      }
    }
    if ([...touched].some(ring => touchesRing(ring, x, z, clearance)) || blocked(x, z, clearance) || inRoad(x, z, clearance, road)) return
    for (let ix = Math.floor((x - 2) / CELL); ix <= Math.floor((x + 2) / CELL); ix++) {
      for (let iz = Math.floor((z - 2) / CELL); iz <= Math.floor((z + 2) / CELL); iz++) {
        if ((placed.get(`${ix}:${iz}`) || []).some(item => Math.hypot(item.x - x, item.z - z) < clearance + .5)) return
      }
    }
    const y = Number(heightAt(x, z)) || 0
    const item = { kind, x, z, y, angle, road }
    points.push(item); byKind.get(kind).push(item)
    const id = key(x, z)
    if (!placed.has(id)) placed.set(id, [])
    placed.get(id).push(item)
  }
  for (const segment of segments) {
    const { rank, half } = segment
    if (rank < 1 || rank > 5) continue
      const [ax, az] = segment.a, [bx, bz] = segment.b
      const dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz)
      if (length < 8) continue
      const ux = dx / length, uz = dz / length, nx = -uz, nz = ux
      const every = spacing.bin
      for (let t = Math.min(7, every / 2); t < Math.min(length - 3, limit * 2); t += every) {
        const x = ax + ux * t, z = az + uz * t
        const side = (hash(x, z, rank) & 1) ? 1 : -1
        const curb = rank <= 4 ? 3.45 : 2.28
        const shoulder = half + curb * .60
        const px = x + nx * shoulder * side, pz = z + nz * shoulder * side
        const angle = Math.atan2(uz, ux) + (side > 0 ? Math.PI : 0)
        if (rank <= 3) add('rail', px, pz, angle, segment)
        if ((hash(x, z, 3) % 5) === 0) {
          const outer = curb * .22
          add('bench', px + nx * side * outer, pz + nz * side * outer, angle, segment)
        }
        if (rank <= 4 || (hash(x, z, 9) % 2) === 0) {
          const outer = curb * .22
          add('lamp', px + nx * side * outer, pz + nz * side * outer, angle, segment)
        }
        add('bin', px - nx * side * .8, pz - nz * side * .8, angle, segment)
      }
  }
  const materials = new Map()
  for (const kind of enabled) {
    const items = byKind.get(kind)
    if (!items.length) continue
    const geometry = furniturePrototype(kind)
    const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: .82, metalness: kind === 'bench' ? .08 : .22 })
    material.name = `街边设施 · ${kind}`
    materials.set(kind, material)
    const mesh = new T.InstancedMesh(geometry, material, items.length)
    mesh.name = `街边设施 · ${kind}`
    const matrix = new T.Matrix4(), rotation = new T.Euler(), scale = new T.Vector3(1, 1, 1)
    for (const [index, item] of items.entries()) {
      rotation.set(0, -item.angle, 0)
      matrix.compose(new T.Vector3(item.x, item.y, item.z), new T.Quaternion().setFromEuler(rotation), scale)
      mesh.setMatrixAt(index, matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
    mesh.userData.items = items
    root.add(mesh)
  }
  root.userData.count = points.length
  root.userData.source = '公开道路中心线与地物避让后的示意设施'
  function update(x = 0, z = 0, distance = Infinity) {
    const radius = Math.max(120, Math.min(limit, Number(distance) * 1.8 + 180))
    root.traverse(node => {
      if (!node.isInstancedMesh) return
      const items = node.userData.items || []
      node.visible = items.some(item => (item.x - x) ** 2 + (item.z - z) ** 2 < radius ** 2)
    })
  }
  function dispose() {
    root.traverse(node => { if (node.isInstancedMesh) node.geometry.dispose() })
    materials.forEach(material => material.dispose())
    root.clear()
  }
  return { root, update, dispose, items: points }
}

export { KINDS }
