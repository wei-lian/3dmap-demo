import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { createBlocks, readRecords } from '../src/views/nanchang/blocks.js'
import { parseCampusCityKit } from '../src/views/city-life/campus-kit.js'

function sample() {
  const buffer = new ArrayBuffer(32), v = new DataView(buffer)
  for (const [i, x, z] of [[0, 100, 200], [16, 600, 700]]) {
    v.setInt32(i, x, true); v.setInt32(i+4, z, true)
    v.setUint8(i+8, 20); v.setUint8(i+9, 12); v.setUint8(i+10, 16)
    v.setInt16(i+12, 7854, true)
  }
  return buffer
}

test('南昌街坊记录使用米制坐标并保持合理体量', async () => {
  const raw = await readFile(new URL('../public/nanchang/blocks.bin', import.meta.url))
  const records = readRecords(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
  assert.ok(records.length > 100000)
  assert.ok(records.every(r => r.width >= 1.3 && r.depth >= .9 && r.height > 0 && r.height <= 3.2))
  assert.deepEqual(readRecords(sample())[0], { x: 10, z: 20, width: 2, depth: 1.2, height: 1.6, style: 0, yaw: -.7854, seed: 0 })
  assert.throws(() => readRecords(new ArrayBuffer(1)))
})

test('南昌街坊保留未建模景点周边并避让独立地标', () => {
  const layer = createBlocks(sample(), () => 2, [
    { id: 'other', x: 10, z: 20 }, { id: 'bayi-museum', x: 60, z: 70 }
  ])
  assert.equal(layer.root.userData.count, 1)
  assert.equal(layer.blocked(10, 20), true)
  assert.equal(layer.blocked(60, 70), false)
  assert.equal(layer.blocked(20, 20), false)
  assert.equal(layer.blocked(NaN, 20), false)
  layer.update(10, 20, 1000, false)
  assert.ok(layer.root.children.some(child => child.visible))
  layer.update(10, 20, 0, true)
  assert.ok(layer.root.children.some(child => child.visible && child.isGroup))
  layer.dispose()
  assert.equal(layer.root.children.length, 0)
})

test('第一视角远处街坊持续显示，远近实例切换不重复', () => {
  const buffer = new ArrayBuffer(48), view = new DataView(buffer)
  for (const [i, x, height] of [[0, 0, 16], [16, 600, 28], [32, 5000, 25]]) {
    view.setInt32(i, x, true)
    view.setUint8(i + 8, 20); view.setUint8(i + 9, 12); view.setUint8(i + 10, height)
  }
  const layer = createBlocks(buffer, () => 2)
  const visibleCount = () => {
    let count = 0
    layer.root.traverseVisible(node => { if (node.isInstancedMesh) count += node.count })
    return count
  }
  for (const [x, distance, firstPerson] of [[0, 0, true], [500, 0, true], [0, 1000, false]]) {
    layer.update(x, 0, distance, firstPerson)
    assert.equal(visibleCount(), 3)
  }
  layer.dispose()
})

test('园区建筑只替换近景选中记录，按原占地和旋转贴地', async () => {
  const bytes = await readFile(new URL('../src/views/city-life/assets/campus-streets.glb', import.meta.url))
  const kit = await parseCampusCityKit(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
  const layer = createBlocks(sample(), () => 3)
  try {
    layer.update(10, 20, 0, true)
    layer.setKit(kit)
    layer.update(10, 20, 0, true)
    const campus = []
    layer.root.traverseVisible(node => { if (node.name.startsWith('园区模型')) campus.push(node) })
    assert.equal(campus.length, 3)
    assert.ok(campus.every(mesh => mesh.count === 1))
    const asset = kit.get('courtyard'), center = asset.bounds.getCenter(new T.Vector3())
    center.y = asset.bounds.min.y
    const matrix = new T.Matrix4()
    campus[0].getMatrixAt(0, matrix)
    assert.ok(center.applyMatrix4(matrix).distanceTo(new T.Vector3(10, 3, 20)) < 1e-5)
    const size = asset.bounds.getSize(new T.Vector3())
    const scale = new T.Vector3().setFromMatrixScale(matrix)
    assert.ok(size.multiply(scale).distanceTo(new T.Vector3(2, 1.6, 1.2)) < 1e-5)
    layer.update(10, 20, 1000, false)
    let visibleCampus = 0
    layer.root.traverseVisible(node => { if (node.name.startsWith('园区模型')) visibleCampus++ })
    assert.equal(visibleCampus, 0)
    layer.setKit(null)
    layer.update(10, 20, 0, true)
    layer.root.traverseVisible(node => assert.ok(!node.name.startsWith('园区模型')))
  } finally { layer.dispose(); kit.dispose() }
})
