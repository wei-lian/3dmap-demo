import test from 'node:test'
import assert from 'node:assert/strict'
import { createWanshougong, wanshougongStops } from '../src/views/nanchang/wanshou-landmark.js'
import { landmarkObstacles, insideLandmarkObstacles } from '../src/views/nanchang/landmark-collision.js'

test('Wanshougong courtyard has finite metre geometry and walkable viewing positions', () => {
  const model = createWanshougong()
  assert.equal(model.userData.units, 'metres')
  assert.ok(model.userData.groundFootprints.length > 12)
  for (const mesh of model.children) {
    if (!mesh.isMesh) continue
    assert.ok([...mesh.geometry.attributes.position.array].every(Number.isFinite))
    mesh.geometry.computeBoundingBox()
    assert.ok(!mesh.geometry.boundingBox.isEmpty())
  }
  const obstacles = landmarkObstacles(model, 0)
  for (const stop of wanshougongStops) {
    assert.equal(insideLandmarkObstacles(obstacles, stop.dx, stop.dz, .1), false, stop.name)
    assert.ok(Math.hypot(stop.dx - stop.targetDx, stop.dz - stop.targetDz) > 1, stop.name)
  }
  assert.equal(insideLandmarkObstacles(obstacles, 0, -5.25), true)
  assert.equal(insideLandmarkObstacles(obstacles, 0, 13), false)
})

test('Wanshougong collision footprints follow scene scaling and translation', () => {
  const model = createWanshougong()
  model.scale.setScalar(.1)
  model.position.set(50, 3, -20)
  const obstacles = landmarkObstacles(model, 3)
  assert.equal(insideLandmarkObstacles(obstacles, 50, -20.525), true)
  assert.equal(insideLandmarkObstacles(obstacles, 50, -18), false)
})
