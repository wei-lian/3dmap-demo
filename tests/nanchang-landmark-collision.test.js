import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { landmarkObstacles, landmarkGreenExclusion, insideLandmarkObstacles, chooseWalkSpawn } from '../src/views/nanchang/landmark-collision.js'

test('地标步行碰撞遵循模型变换并忽略架空构件', () => {
  const root = new T.Group()
  root.position.set(10, 3, 20)
  root.rotation.y = Math.PI / 2
  root.scale.setScalar(.1)
  const ground = new T.Mesh(new T.BoxGeometry(4, 2, 8))
  ground.position.y = 1
  const overhead = new T.Mesh(new T.BoxGeometry(20, 2, 20))
  overhead.position.y = 8
  root.add(ground, overhead)
  const boxes = landmarkObstacles(root, 3)
  assert.equal(boxes.length, 1)
  assert.equal(insideLandmarkObstacles(boxes, 10.3, 20), true)
  assert.equal(insideLandmarkObstacles(boxes, 10, 20.3), false)
  ground.geometry.dispose()
  overhead.geometry.dispose()
})

test('第一视角优先选择视线没有穿过其他建筑的落脚点', () => {
  const blocked = (x, z) => x > 1 && x < 3 && Math.abs(z) < .5
  assert.deepEqual(chooseWalkSpawn(0, 0, [[4, 0], [0, 4]], blocked), [0, 4])
  assert.deepEqual(chooseWalkSpawn(0, 0, [[4, 0]], blocked), [4, 0])
  assert.deepEqual(chooseWalkSpawn(0, 0, [[4, 0], [0, 4]], blocked, [], false), [4, 0])
})

test('示意树位避开地标及入口通道', () => {
  const model = new T.Mesh(new T.BoxGeometry(4, 2, 6))
  model.position.set(10, 1, 20)
  const east = landmarkGreenExclusion(model, 'east')
  const south = landmarkGreenExclusion(model, 'south')
  assert.ok(east.maxX > south.maxX + 7)
  assert.ok(south.maxZ > east.maxZ + 4)
  assert.equal(insideLandmarkObstacles([east], 18, 20, 0), true)
  model.geometry.dispose()
  model.material.dispose()
})
