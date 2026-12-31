import test from 'node:test'
import assert from 'node:assert/strict'
import { scenicStops } from '../src/views/nanchang/scenic-stops.js'
import { createDetailedLandmark } from '../src/views/nanchang/landmarks.js'
import { landmarkObstacles, insideLandmarkObstacles } from '../src/views/nanchang/landmark-collision.js'
import { TENGWANG_MODEL_SCALE } from '../src/views/nanchang/landmark-footprints.js'

test('scenic viewpoints are outside the authored ground obstacles', () => {
  for (const [id, stops] of Object.entries(scenicStops)) {
    const model = createDetailedLandmark(id)
    assert.ok(model, id)
    model.scale.setScalar(id === 'bayi-museum' ? .1 : id === 'shengjin' ? .025 : TENGWANG_MODEL_SCALE)
    const obstacles = landmarkObstacles(model, 0)
    for (const stop of stops) {
      assert.equal(insideLandmarkObstacles(obstacles, stop.dx, stop.dz), false, `${id}: ${stop.name}`)
    }
  }
})

test('named Tengwang pavilions use the corresponding modelled wings', () => {
  const stops = scenicStops.tengwang
  assert.equal(scenicStops['wangteng-park'], stops)
  for (const [name, side] of [['挹翠亭', -1], ['压江亭', 1]]) {
    const stop = stops.find(item => item.name === name)
    assert.ok(stop)
    assert.equal(stop.targetDx, 0)
    assert.ok(Math.abs(stop.targetDz - side * 120 * TENGWANG_MODEL_SCALE) < 1e-6)
    assert.ok(stop.targetHeight > 0)
  }
})
