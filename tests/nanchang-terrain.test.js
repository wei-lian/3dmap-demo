import test from 'node:test'
import assert from 'node:assert/strict'
import { BufferGeometry, Float32BufferAttribute } from 'three'
import { createTerrainSampler } from '../src/views/nanchang/terrain-sampler.js'
import { cleanNanchangElevation } from '../scripts/nanchang/elevation-reader.js'

test('南昌地表采样与渲染三角面一致，边缘不跨越空洞', () => {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute([
    0, 0, 0, 20, 2, 0, 0, 4, 20, 20, 10, 20,
    60, 7, 0, 80, 7, 0, 60, 7, 20
  ], 3))
  geometry.setIndex([0, 2, 1, 1, 2, 3, 4, 6, 5])
  const height = createTerrainSampler(geometry)
  assert.equal(height(5, 5), 1.5)
  assert.equal(height(15, 15), 6.5)
  assert.equal(height(10, 10), 3)
  assert.equal(height(65, 5), 7)
  assert.equal(height(40, 5), null)
  assert.equal(height(-1, 0), null)
  assert.equal(height(NaN, 0), null)
})

test('南昌高程清理孤立异常并保留连续地形', () => {
  const values = new Int16Array(49).fill(35)
  values[24] = 720
  const cleaned = cleanNanchangElevation(values, 7, 7)
  assert.equal(cleaned[24], 35)
  assert.equal(values[24], 720)
  assert.throws(() => cleanNanchangElevation(values, 8, 7))
})
