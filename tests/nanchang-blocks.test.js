import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createBlocks, readRecords } from '../src/views/nanchang/blocks.js'

async function loadBlocks() {
  const buffer = await readFile(new URL('../public/nanchang/blocks.bin', import.meta.url))
  return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength)
}

test('南昌街坊二进制记录可读取并覆盖城市楼群', async () => {
  const buffer = await loadBlocks()
  const records = readRecords(buffer)
  assert.equal(records.length, 6750)
  assert.ok(records.some(record => record.height > 4))
  assert.ok(records.every(record => record.width >= 2.4 && record.depth >= 2.4))
})

test('南昌街坊层按视距切换并提供避让查询', async () => {
  const buffer = await loadBlocks()
  const layer = createBlocks(buffer, () => 2, [{ x: 0, z: 0 }])
  layer.update(0, 0, 1000, false)
  assert.equal(layer.root.visible, true)
  assert.equal(layer.root.children[0].visible, false)
  assert.equal(layer.root.children[1].visible, true)
  layer.update(0, 0, 9000, false)
  assert.equal(layer.root.children[0].visible, true)
  assert.equal(layer.root.children[1].visible, false)
  assert.equal(layer.blocked(0, 0), false)
  assert.equal(layer.blocked(Number.NaN, 0), false)
  layer.update(0, 0, 1000, true)
  assert.equal(layer.root.visible, false)
  layer.dispose()
  assert.equal(layer.root.children.length, 0)
})
