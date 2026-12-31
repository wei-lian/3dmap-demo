import test from 'node:test'
import assert from 'node:assert/strict'
import { createParkBlocker } from '../src/views/city-life/park-blocker.js'

test('公园避障覆盖道路宽度、河道、建筑边缘及水域孔洞', () => {
  const blocked = createParkBlocker({
    roads: [[3, [-500, 0, 500, 0]]],
    streams: [[0, [0, 100, 100, 100]]],
    lakes: [[[200, 200, 300, 200, 300, 300, 200, 300], [220, 220, 280, 220, 280, 280, 220, 280]]],
    buildings: [[10, [400, 400, 420, 400, 420, 420, 400, 420]]]
  })
  assert.equal(blocked(0, 7), true)
  assert.equal(blocked(0, 10), false)
  assert.equal(blocked(0, 10, 2), true)
  assert.equal(blocked(50, 103), true)
  assert.equal(blocked(210, 210), true)
  assert.equal(blocked(250, 250), false)
  assert.equal(blocked(221, 250, 2), true)
  assert.equal(blocked(421, 410, 2), true)
  assert.equal(blocked(425, 410, 2), false)
  assert.equal(blocked(NaN, 0), true)
})

test('街坊二进制轮廓按旋转后的矩形避让', () => {
  const blocks = new ArrayBuffer(16), data = new DataView(blocks)
  data.setInt32(0, 200, true); data.setInt32(4, 200, true)
  data.setUint8(8, 20); data.setUint8(9, 4)
  data.setInt16(12, Math.round(-Math.PI / 2 * 10000), true)
  const blocked = createParkBlocker({ blocks })
  assert.equal(blocked(200, 208), true)
  assert.equal(blocked(208, 200), false)
  assert.equal(blocked(203, 208, 1.1), true)
  assert.throws(() => createParkBlocker({ blocks: new ArrayBuffer(15) }))
})
