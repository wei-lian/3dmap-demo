import * as T from 'three'

// 街坊编译器把原始公开坐标转换为十米级场景单位。
// blocks.bin 中 x/z 已是场景单位整数，宽/深/高用原始米整数除以 10。
const CELL = 96
const MAX_DISTANCE = 15000
const NEAR_DISTANCE = 4800
const STYLE_COLORS = [0xa9c3bc, 0x94b2aa, 0x8fa8a0]

function makeMaterial() {
  // InstancedMesh supplies per-instance colors through instanceColor. Do not
  // enable vertex colors here because the shared unit box has no color buffer,
  // which would multiply every block by black on WebGL implementations that
  // require an explicit vertex attribute.
  return new T.MeshStandardMaterial({ color: 0xffffff, roughness: .84, metalness: .02 })
}

function readRecords(buffer) {
  const view = new DataView(buffer)
  if (view.byteLength % 16) throw new Error('南昌街坊数据不完整')
  const records = []
  for (let offset = 0; offset < view.byteLength; offset += 16) {
    const x = view.getInt32(offset, true)
    const z = view.getInt32(offset + 4, true)
    const width = Math.max(2.4, view.getUint8(offset + 8) / 10)
    const depth = Math.max(2.4, view.getUint8(offset + 9) / 10)
    const height = Math.max(1.2, view.getUint8(offset + 10) / 10)
    const style = view.getUint8(offset + 11) % STYLE_COLORS.length
    const yaw = -view.getInt16(offset + 12, true) / 10000
    records.push({ x, z, width, depth, height, style, yaw })
  }
  return records
}

function makeInstances(records, heightAt, near = false) {
  const geometry = new T.BoxGeometry(1, 1, 1)
  const mesh = new T.InstancedMesh(geometry, makeMaterial(), records.length)
  mesh.name = near ? '南昌示意街坊近景楼体' : '南昌示意街坊远景楼体'
  mesh.castShadow = false
  mesh.receiveShadow = true
  const matrix = new T.Matrix4()
  const position = new T.Vector3()
  const scale = new T.Vector3()
  const rotation = new T.Quaternion()
  const color = new T.Color()
  records.forEach((record, index) => {
    const base = Math.max(.4, Number(heightAt(record.x, record.z)) || .4)
    const overviewScale = near ? 1 : 1.75
    const height = record.height * (near ? 1 : 2.2)
    position.set(record.x, base + height / 2, record.z)
    rotation.setFromAxisAngle(new T.Vector3(0, 1, 0), record.yaw)
    scale.set(record.width * overviewScale, height, record.depth * overviewScale)
    matrix.compose(position, rotation, scale)
    mesh.setMatrixAt(index, matrix)
    color.setHex(STYLE_COLORS[record.style])
    mesh.setColorAt(index, color)
  })
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  return mesh
}

function makeRoofs(records, heightAt) {
  const geometry = new T.ConeGeometry(.5, .18, 4)
  const mesh = new T.InstancedMesh(geometry, makeMaterial(), records.length)
  mesh.name = '南昌示意街坊屋顶'
  mesh.castShadow = false
  mesh.receiveShadow = true
  const matrix = new T.Matrix4()
  const position = new T.Vector3()
  const scale = new T.Vector3()
  const rotation = new T.Quaternion()
  const color = new T.Color()
  records.forEach((record, index) => {
    const base = Math.max(.4, Number(heightAt(record.x, record.z)) || .4)
    position.set(record.x, base + record.height + .14, record.z)
    rotation.setFromAxisAngle(new T.Vector3(0, 1, 0), record.yaw + Math.PI / 4)
    scale.set(record.width * .86, 1, record.depth * .86)
    matrix.compose(position, rotation, scale)
    mesh.setMatrixAt(index, matrix)
    color.setHex(record.style === 1 ? 0x6d8b83 : record.style === 2 ? 0x71847d : 0x7e9e92)
    mesh.setColorAt(index, color)
  })
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  return mesh
}

/** Build deterministic infill blocks from public land-use compiler records. */
export function createBlocks(buffer, heightAt = () => 0, places = []) {
  const records = readRecords(buffer)
  const root = new T.Group()
  root.name = '南昌城市示意街坊'
  const far = makeInstances(records, heightAt, false)
  const near = new T.Group()
  near.name = '南昌城市示意街坊近景'
  near.add(makeInstances(records, heightAt, true), makeRoofs(records, heightAt))
  near.visible = false
  root.add(far, near)
  root.userData.count = records.length
  root.userData.source = 'OpenStreetMap land-use infill'

  // 将街坊包围盒放入稀疏哈希，用于第一视角避让。
  const cells = new Map()
  const cellKey = (x, z) => `${x}:${z}`
  const add = (ix, iz, record) => {
    const key = cellKey(ix, iz)
    const list = cells.get(key)
    if (list) list.push(record)
    else cells.set(key, [record])
  }
  for (const record of records) {
    const minX = record.x - record.width / 2, maxX = record.x + record.width / 2
    const minZ = record.z - record.depth / 2, maxZ = record.z + record.depth / 2
    for (let ix = Math.floor(minX / CELL); ix <= Math.floor(maxX / CELL); ix++) {
      for (let iz = Math.floor(minZ / CELL); iz <= Math.floor(maxZ / CELL); iz++) add(ix, iz, record)
    }
  }
  const placeClearance = places.map(place => [Number(place.x) || 0, Number(place.z) || 0])
  function blocked(x, z, margin = 0) {
    const px = Number(x), pz = Number(z), safe = Math.max(0, Number(margin) || 0)
    if (!Number.isFinite(px) || !Number.isFinite(pz)) return false
    for (const [placeX, placeZ] of placeClearance) if (Math.hypot(px - placeX, pz - placeZ) < 8 + safe) return false
    const minX = Math.floor((px - safe) / CELL), maxX = Math.floor((px + safe) / CELL)
    const minZ = Math.floor((pz - safe) / CELL), maxZ = Math.floor((pz + safe) / CELL)
    const seen = new Set()
    for (let ix = minX; ix <= maxX; ix++) {
      for (let iz = minZ; iz <= maxZ; iz++) {
        for (const record of cells.get(cellKey(ix, iz)) || []) {
          if (seen.has(record)) continue
          seen.add(record)
          if (Math.abs(px - record.x) <= record.width / 2 + safe && Math.abs(pz - record.z) <= record.depth / 2 + safe) return true
        }
      }
    }
    return false
  }

  function update(x = 0, z = 0, distance = 99999, firstPerson = false) {
    if (firstPerson || distance > MAX_DISTANCE) {
      root.visible = false
      return
    }
    root.visible = true
    const close = distance < NEAR_DISTANCE
    far.visible = !close
    near.visible = close
  }

  function dispose() {
    root.traverse(node => {
      if (!node.isMesh) return
      node.geometry?.dispose?.()
      node.material?.dispose?.()
    })
    root.clear()
    cells.clear()
  }

  return { root, update, blocked, dispose }
}

export { readRecords }
