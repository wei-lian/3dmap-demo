import * as T from 'three'
import { LANDMARK_BOUNDS } from './buildings.js'

// 16-byte records contain metre coordinates, width/depth/height, land-use
// style and rotation. The compiler checks mapped roads, water and buildings.
const CELL = 48
const FAR_CELL = 320
const COLORS = [0xf2e9d9, 0xe8eef0, 0xe1e3da]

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
    // A low polygon pitched roof remains legible from across the river.
    band(ring(-.3), ring(.91), 0xfffaee)
    const [a,b,c,d] = ring(.91), l = [-.36,1,0], r = [.36,1,0]
    tri(a,d,l,0xb9c2bb); tri(b,r,c,0xb9c2bb)
    quad(a,l,r,b,0x8d9d9b); quad(d,c,r,l,0xa3aeaa)
  } else if (kind === 'farTower') {
    band(ring(-.3), ring(.94), 0xfffaee)
    cap(ring(.94), 0xa0adac)
    band(ring(.94, .29), ring(1, .29), 0xd1d5c9)
    cap(ring(1, .29), 0x829794)
  } else if (kind === 'tower') {
    const levels = [-.3, .12, .19, .77, .82, .94]
    const ink = [0xd8d1c4, 0x9aaeb3, 0xfff8e9, 0x9daeb2, 0xf5eadd]
    for (let i = 0; i < ink.length; i++) band(ring(levels[i]), ring(levels[i+1]), ink[i])
    cap(ring(.94), 0xa7b4b5)
    band(ring(.94, .31), ring(1, .31), 0xf6eee0)
    cap(ring(1, .31), 0xa7b4b5)
    for (const side of [-1, 1]) {
      const d = .503 * side
      for (const y of [.24, .40, .56]) {
        for (const a of [-.30, 0, .30]) {
          quad([a-.095,y,d],[a+.095,y,d],[a+.095,y+.09,d],[a-.095,y+.09,d],0x738b91)
          quad([d,y,a-.095],[d,y,a+.095],[d,y+.09,a+.095],[d,y+.09,a-.095],0x738b91)
        }
      }
    }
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
  const reserved = places.filter(p => LANDMARK_BOUNDS[p.id] && Number.isFinite(p.x) && Number.isFinite(p.z))
  const cells = new Map(), farCells = new Map()
  let count = 0
  for (const record of readRecords(buffer)) {
    const radius = Math.hypot(record.width, record.depth) / 2
    if (reserved.some(p => {
      const bounds = LANDMARK_BOUNDS[p.id]
      return Math.abs(record.x - p.x) < bounds[0] + radius + .4 && Math.abs(record.z - p.z) < bounds[1] + radius + .4
    })) continue
    const ix = Math.floor(record.x / CELL), iz = Math.floor(record.z / CELL), key = `${ix}:${iz}`
    if (!cells.has(key)) cells.set(key, { x: (ix+.5)*CELL, z: (iz+.5)*CELL, records: [], farKeys: new Set(), root: null })
    record.cellKey = key
    cells.get(key).records.push(record)
    const fx = Math.floor(record.x / FAR_CELL), fz = Math.floor(record.z / FAR_CELL), fk = `${fx}:${fz}`
    if (!farCells.has(fk)) farCells.set(fk, { x: (fx+.5)*FAR_CELL, z: (fz+.5)*FAR_CELL, records: [], root: null })
    cells.get(key).farKeys.add(fk)
    farCells.get(fk).records.push(record)
    count++
  }
  const forms = Object.fromEntries(['far', 'farTower', 'house', 'factory', 'tower'].map(kind => [kind, prototype(kind)]))
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  const mat = new T.Matrix4(), scale = new T.Vector3(), color = new T.Color()
  let campusKit = null
  function baseHeight(record) {
    if (record.base === undefined) {
      const height = heightAt(record.x, record.z)
      record.base = Number.isFinite(height) ? height : .4
    }
    return record.base
  }
  function instance(rows, kind) {
    const mesh = new T.InstancedMesh(forms[kind], material, rows.length)
    mesh.name = `示意街坊 · ${kind}`
    for (const [i, r] of rows.entries()) {
      const y = baseHeight(r)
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
  function campusKind(r) {
    if (!campusKit || r.style === 2 || r.seed % 8 !== 0 || r.width / r.depth < 1.1 || r.width / r.depth > 2.5) return null
    if (r.height > 2.1) return 'tower'
    if (r.style === 1) return 'shop'
    return r.height < 1.7 && r.width >= 2 ? 'courtyard' : 'residence'
  }
  function campusInstances(rows, kind) {
    const asset = campusKit.get(kind), size = asset.bounds.getSize(new T.Vector3())
    const center = asset.bounds.getCenter(new T.Vector3())
    center.y = asset.bounds.min.y
    const group = new T.Group()
    for (const part of asset.parts) {
      // The shared material participates in the street-window clipping shader.
      const mesh = new T.InstancedMesh(part.geometry, material, rows.length)
      mesh.name = `园区模型 · ${kind}`
      for (const [i, r] of rows.entries()) {
        mat.makeRotationY(r.yaw).scale(scale.set(r.width / size.x, r.height / size.y, r.depth / size.z))
          .setPosition(
            r.x - (mat.elements[0]*center.x + mat.elements[4]*center.y + mat.elements[8]*center.z),
            baseHeight(r) - mat.elements[5]*center.y,
            r.z - (mat.elements[2]*center.x + mat.elements[6]*center.y + mat.elements[10]*center.z))
        mesh.setMatrixAt(i, mat)
      }
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
      group.add(mesh)
    }
    return group
  }
  function detailCell(cell, useCampus = false) {
    const group = cell.root
    const slot = useCampus ? 'campus' : 'detail'
    if (group.userData[slot]) return
    const detail = new T.Group()
    const rows = { house: [], factory: [], tower: [] }
    const campus = { courtyard: [], residence: [], shop: [], tower: [] }
    for (const r of cell.records) {
      const kind = useCampus && campusKind(r)
      if (kind) campus[kind].push(r)
      else rows[r.style === 2 ? 'factory' : r.height > 2.1 ? 'tower' : 'house'].push(r)
    }
    for (const [kind, list] of Object.entries(rows)) if (list.length) detail.add(instance(list, kind))
    for (const [kind, list] of Object.entries(campus)) if (list.length) detail.add(campusInstances(list, kind))
    group.userData[slot] = detail
    group.add(detail)
  }
  function setKit(kit) {
    if (kit === campusKit) return
    campusKit = kit || null
    lastUpdate = ''
    for (const cell of cells.values()) if (cell.root) {
      for (const slot of ['detail', 'campus']) {
        const group = cell.root.userData[slot]
        if (!group) continue
        group.traverse(node => { if (node.isInstancedMesh) node.dispose() })
        cell.root.remove(group)
        delete cell.root.userData[slot]
      }
    }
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
  let lastUpdate = '', nearKeys = new Set(), farReady = false
  function refreshFar(cell, active) {
    // Reuse the same instance buffer; remove only records currently represented
    // by detailed cells, so a camera can look past the detailed area.
    const keys = new Set(cell.records.map(r => r.cellKey).filter(key => active.has(key)))
    const signature = [...keys].sort().join('|')
    if (cell.signature === signature && cell.root) return
    const rows = keys.size ? cell.records.filter(r => !keys.has(r.cellKey)) : cell.records
    if (!cell.root) {
      cell.root = new T.Group()
      cell.root.name = '南昌街坊远景'
      const towers = cell.records.filter(r => r.style !== 2 && r.height > 2.1).length
      cell.meshes = {}
      for (const [kind, capacity] of [['far', cell.records.length - towers], ['farTower', towers]]) {
        if (!capacity) continue
        const mesh = new T.InstancedMesh(forms[kind], material, capacity)
        cell.meshes[kind] = mesh
        cell.root.add(mesh)
      }
      root.add(cell.root)
    }
    const counts = { far: 0, farTower: 0 }
    for (const r of rows) {
      const kind = r.style !== 2 && r.height > 2.1 ? 'farTower' : 'far'
      const mesh = cell.meshes[kind], i = counts[kind]++
      const y = baseHeight(r)
      mat.makeRotationY(r.yaw).scale(scale.set(r.width, r.height, r.depth)).setPosition(r.x, y, r.z)
      mesh.setMatrixAt(i, mat)
      mesh.setColorAt(i, color.setHex(COLORS[r.style]))
    }
    for (const [kind, mesh] of Object.entries(cell.meshes)) {
      mesh.count = counts[kind]
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingSphere()
    }
    cell.signature = signature
  }
  function update(x = 0, z = 0, distance = 99999, firstPerson = false) {
    root.visible = Number.isFinite(x + z + distance)
    if (!root.visible) return
    const key = `${Math.floor(x/4)}:${Math.floor(z/4)}:${Math.ceil(distance/32)}:${firstPerson}`
    if (key === lastUpdate) return
    lastUpdate = key
    const radius = firstPerson ? 65 : Math.min(130, Math.max(55, distance * .65))
    const active = new Set()
    for (const [key, cell] of cells) {
      const dx = Math.max(0, Math.abs(cell.x-x)-CELL/2), dz = Math.max(0, Math.abs(cell.z-z)-CELL/2)
      const show = (firstPerson || distance < 180) && dx*dx + dz*dz <= radius*radius
      if (show) active.add(key)
      if (show && !cell.root) makeCell(cell)
      if (cell.root) {
        cell.root.visible = show
        if (show) {
          const useCampus = !!campusKit && (firstPerson || distance < 50) && dx*dx + dz*dz <= 24**2
          detailCell(cell, useCampus)
          if (cell.root.userData.detail) cell.root.userData.detail.visible = !useCampus
          if (cell.root.userData.campus) cell.root.userData.campus.visible = useCampus
        }
      }
    }
    // Keep every city tile available in both viewing modes. Three.js culls
    // off-screen tiles by their instance bounds rather than a hard distance.
    if (!farReady || active.size !== nearKeys.size || [...active].some(key => !nearKeys.has(key))) {
      if (!farReady) {
        for (const cell of farCells.values()) refreshFar(cell, active)
      } else {
        const changed = new Set([...active].filter(key => !nearKeys.has(key)))
        for (const key of nearKeys) if (!active.has(key)) changed.add(key)
        const affected = new Set()
        for (const key of changed) for (const farKey of cells.get(key).farKeys) affected.add(farKey)
        for (const key of affected) refreshFar(farCells.get(key), active)
      }
      nearKeys = active
      farReady = true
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
  return { root, update, blocked, dispose, setKit, materials: [material] }
}
