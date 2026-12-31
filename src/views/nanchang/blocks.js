import * as T from 'three'
import { LANDMARK_BOUNDS } from './buildings.js'

// 16-byte records contain metre coordinates, width/depth/height, land-use
// style and rotation. The compiler checks mapped roads, water and buildings.
const CELL = 96
const FAR_CELL = 800
const COLORS = [0xf2e9d9, 0xe8eef0, 0xe1e3da]
const ROOFS = [0x687775, 0x778e98, 0x8a8275]

export function readRecords(buffer) {
  const view = new DataView(buffer)
  if (view.byteLength % 16) throw new Error('南昌街坊数据不完整')
  const records = []
  for (let i = 0; i < view.byteLength; i += 16) {
    const x = view.getInt32(i, true) / 10, z = view.getInt32(i + 4, true) / 10
    const width = view.getUint8(i + 8) / 10, depth = view.getUint8(i + 9) / 10
    const height = view.getUint8(i + 10) / 10, style = view.getUint8(i + 11) % 3
    const yaw = -view.getInt16(i + 12, true) / 10000
    records.push({ x, z, width, depth, height, style, yaw, seed: view.getUint16(i + 14, true) })
  }
  return records
}

// Geometries follow the same pitched roofs, windows and stepped towers used
// by the Shaoxing atlas, with unit height from 0 to 1.
function prototype(kind) {
  const positions = [], colors = [], color = new T.Color()
  function tri(a, b, c, ink) {
    positions.push(...a, ...b, ...c)
    color.setHex(ink)
    for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b)
  }
  function quad(a, b, c, d, ink) { tri(a, b, c, ink); tri(a, c, d, ink) }
  const ring = (y, r = .5) => [[-r,y,-r],[r,y,-r],[r,y,r],[-r,y,r]]
  function band(a, b, ink) {
    for (let i = 0; i < 4; i++) quad(a[i], b[i], b[(i+1)%4], a[(i+1)%4], ink)
  }
  function cap(a, ink) { quad(a[0], a[3], a[2], a[1], ink) }
  if (kind === 'far') {
    band(ring(-.3), ring(1), 0xfffaee)
    cap(ring(1), 0xb0bbb9)
  } else if (kind === 'tower') {
    const levels = [-.3, .12, .19, .77, .82, .94]
    const ink = [0xd8d1c4, 0x9aaeb3, 0xfff8e9, 0x9daeb2, 0xf5eadd]
    for (let i = 0; i < ink.length; i++) band(ring(levels[i]), ring(levels[i+1]), ink[i])
    cap(ring(.94), 0xa7b4b5)
    band(ring(.94, .31), ring(1, .31), 0xf6eee0)
    cap(ring(1, .31), 0xa7b4b5)
  } else {
    const factory = kind === 'factory'
    band(ring(-.3), ring(.13), 0xd7cdbb)
    band(ring(.13), ring(.84), 0xfff7e8)
    for (const side of [-1, 1]) {
      const d = .503 * side
      for (const y of factory ? [.47] : [.25, .57]) {
        for (const x of [-.30, 0, .30]) {
          quad([x-.08,y,d],[x+.08,y,d],[x+.08,y+.16,d],[x-.08,y+.16,d],0x60747a)
        }
        for (const z of [-.23, .23]) {
          quad([d,y,z-.07],[d,y,z+.07],[d,y+.16,z+.07],[d,y+.16,z-.07],0x61767a)
        }
      }
    }
    const [a,b,c,d] = ring(.84), l = [-.5,1,0], r = [.5,1,0]
    tri(a,d,l,0xfff5e6); tri(b,r,c,0xfff5e6)
    quad(a,l,r,b,factory ? 0x829ba4 : 0x58646a)
    quad(d,c,r,l,factory ? 0x9eb4b8 : 0x747975)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}

function overlaps(record, x, z, margin) {
  const dx = x - record.x, dz = z - record.z
  const c = Math.cos(record.yaw), s = Math.sin(record.yaw)
  const lx = dx * c - dz * s, lz = dx * s + dz * c
  return Math.abs(lx) <= record.width / 2 + margin && Math.abs(lz) <= record.depth / 2 + margin
}

export function createBlocks(buffer, heightAt = () => 0, places = []) {
  const root = new T.Group()
  root.name = '南昌示意街坊'
  const reserved = places.filter(p => Number.isFinite(p.x) && Number.isFinite(p.z))
  const cells = new Map(), farCells = new Map()
  let count = 0
  for (const record of readRecords(buffer)) {
    const radius = Math.hypot(record.width, record.depth) / 2
    if (reserved.some(p => {
      const bounds = LANDMARK_BOUNDS[p.id]
      return bounds ? Math.abs(record.x - p.x) < bounds[0] + radius + .4 && Math.abs(record.z - p.z) < bounds[1] + radius + .4
        : Math.hypot(record.x - p.x, record.z - p.z) < 8 + radius
    })) continue
    const ix = Math.floor(record.x / CELL), iz = Math.floor(record.z / CELL), key = `${ix}:${iz}`
    if (!cells.has(key)) cells.set(key, { x: (ix+.5)*CELL, z: (iz+.5)*CELL, records: [], root: null })
    cells.get(key).records.push(record)
    const fx = Math.floor(record.x / FAR_CELL), fz = Math.floor(record.z / FAR_CELL), fk = `${fx}:${fz}`
    if (!farCells.has(fk)) farCells.set(fk, { x: (fx+.5)*FAR_CELL, z: (fz+.5)*FAR_CELL, records: [], root: null })
    farCells.get(fk).records.push(record)
    count++
  }
  const forms = Object.fromEntries(['far', 'house', 'factory', 'tower'].map(kind => [kind, prototype(kind)]))
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  const mat = new T.Matrix4(), scale = new T.Vector3(), color = new T.Color()
  function instance(rows, kind) {
    const mesh = new T.InstancedMesh(forms[kind], material, rows.length)
    mesh.name = `示意街坊 · ${kind}`
    for (const [i, r] of rows.entries()) {
      const y = r.base ??= Number(heightAt(r.x, r.z)) || .4
      mat.makeRotationY(r.yaw).scale(scale.set(r.width, r.height, r.depth)).setPosition(r.x, y, r.z)
      mesh.setMatrixAt(i, mat)
      mesh.setColorAt(i, color.setHex(COLORS[r.style]))
    }
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
    return mesh
  }
  function makeCell(cell) {
    const group = new T.Group()
    cell.root = group
    root.add(group)
  }
  function detailCell(cell) {
    const group = cell.root
    if (group.userData.detail) return
    const detail = new T.Group()
    const rows = { house: [], factory: [], tower: [] }
    for (const r of cell.records) rows[r.style === 2 ? 'factory' : r.height > 2.1 ? 'tower' : 'house'].push(r)
    for (const [kind, list] of Object.entries(rows)) if (list.length) detail.add(instance(list, kind))
    group.userData.detail = detail
    group.add(detail)
  }
  function blocked(x, z, margin = 0) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false
    const m = Math.max(0, Number(margin) || 0), reach = 5 + m
    for (let ix = Math.floor((x-reach)/CELL); ix <= Math.floor((x+reach)/CELL); ix++) {
      for (let iz = Math.floor((z-reach)/CELL); iz <= Math.floor((z+reach)/CELL); iz++) {
        for (const r of cells.get(`${ix}:${iz}`)?.records || []) if (overlaps(r, x, z, m)) return true
      }
    }
    return false
  }
  let lastUpdate = ''
  function update(x = 0, z = 0, distance = 99999, firstPerson = false) {
    root.visible = firstPerson || distance < 30000
    if (!root.visible) return
    const key = `${Math.floor(x/16)}:${Math.floor(z/16)}:${Math.ceil(distance/32)}:${firstPerson}`
    if (key === lastUpdate) return
    lastUpdate = key
    const radius = firstPerson ? 110 : Math.min(9000, Math.max(180, distance * 1.7 + 100))
    const detailed = firstPerson || distance < 180
    // Coarse tiles keep the city overview to a small number of draw calls.
    for (const cell of farCells.values()) {
      const dx = Math.max(0, Math.abs(cell.x-x)-FAR_CELL/2), dz = Math.max(0, Math.abs(cell.z-z)-FAR_CELL/2)
      const show = !detailed && dx*dx + dz*dz <= radius*radius
      if (show && !cell.root) {
        cell.root = instance(cell.records, 'far')
        root.add(cell.root)
      }
      if (cell.root) cell.root.visible = show
    }
    for (const cell of cells.values()) {
      const dx = Math.max(0, Math.abs(cell.x-x)-CELL/2), dz = Math.max(0, Math.abs(cell.z-z)-CELL/2)
      const show = detailed && dx*dx + dz*dz <= radius*radius
      if (show && !cell.root) { makeCell(cell); detailCell(cell) }
      if (cell.root) cell.root.visible = show
    }
  }
  function dispose() {
    root.traverse(node => { if (node.isInstancedMesh) node.dispose() })
    Object.values(forms).forEach(g => g.dispose())
    material.dispose()
    root.clear()
    cells.clear()
    farCells.clear()
  }
  root.userData.count = count
  root.userData.source = '示意街坊，依据公开土地利用并避让已知道路、水域与建筑'
  return { root, update, blocked, dispose, materials: [material] }
}
