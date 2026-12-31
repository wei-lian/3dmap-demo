import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createBlocks, readRecords } from '../src/views/nanchang/blocks.js'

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
