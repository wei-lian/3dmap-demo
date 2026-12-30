import test from 'node:test'
import assert from 'node:assert/strict'
import { createBuildings, centerAndExtent } from '../src/views/nanchang/buildings.js'

test('南昌建筑轮廓统一按十米级场景坐标缩放', () => {
  const footprint = centerAndExtent([0, 0, 100, 0, 100, 50, 0, 50, 0, 0])
  assert.deepEqual(footprint.points[0], [0, 0])
  assert.equal(footprint.cx, 5)
  assert.equal(footprint.cz, 2.5)
  assert.equal(footprint.width, 10)
  assert.equal(footprint.depth, 5)
})

test('南昌建筑层提供远近景切换和空间碰撞查询', () => {
  const data = { outline: [-1000, -1000, 1000, -1000, 1000, 1000, -1000, 1000] }
  const rows = [[20, [250, 250, 350, 250, 350, 350, 250, 350]], [18, [-80, -80, 80, -80, 80, 80, -80, 80]]]
  const layer = createBuildings(rows, data, () => 2, [{ x: 0, z: 0 }])

  assert.equal(layer.root.userData.count, 1)
  assert.equal(layer.blocked(30, 30), true)
  assert.equal(layer.blocked(40, 40), false)
  assert.equal(layer.blocked(24, 30, 1), true)
  assert.equal(layer.blocked(Number.NaN, 30), false)

  layer.update(0, 0, 1000, false)
  assert.equal(layer.root.children[0].visible, false)
  assert.equal(layer.root.children[1].visible, true)
  layer.update(0, 0, 8000, false)
  assert.equal(layer.root.children[0].visible, true)
  assert.equal(layer.root.children[1].visible, false)
  layer.update(0, 0, 1000, true)
  assert.equal(layer.root.children[0].visible, false)
  assert.equal(layer.root.children[1].visible, true)
  layer.dispose()
  assert.equal(layer.root.children.length, 0)
})
