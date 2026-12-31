import test from 'node:test'
import assert from 'node:assert/strict'
import { tengwangGroundOutline, tengwangSurfaceMasks, TENGWANG_MODEL_SCALE } from '../src/views/nanchang/landmark-footprints.js'

function contains(flat, x, z) {
  let inside = false
  for (let i = 0, j = flat.length - 2; i < flat.length; j = i, i += 2) {
    const ax = flat[i], az = flat[i + 1], bx = flat[j], bz = flat[j + 1]
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside
  }
  return inside
}

test('滕王阁地表遮罩沿模型基座和台阶，保留外侧道路', () => {
  const outline = tengwangGroundOutline(0, 0)
  const scale = TENGWANG_MODEL_SCALE * 10
  const localContains = (x, z) => contains(outline, z * scale, -x * scale)
  assert.equal(contains(outline, 0, 0), true)
  assert.equal(localContains(80, 60), true)
  assert.equal(localContains(34, 106), true)
  assert.equal(localContains(40, 106), false)
  assert.equal(localContains(90, 0), false)
  assert.equal(contains(outline, 100 * scale, 0), true)
  assert.equal(contains(outline, 0, 100 * scale), false)
  assert.equal(tengwangSurfaceMasks.length, 7)
})
