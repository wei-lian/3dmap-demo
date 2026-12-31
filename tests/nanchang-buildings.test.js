import test from 'node:test'
import assert from 'node:assert/strict'
import { createBuildings, centerAndExtent, displayBuildingHeight } from '../src/views/nanchang/buildings.js'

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
  const layer = createBuildings(rows, data, () => 2, [{ id: 'tengwang', x: 0, z: 0 }])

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

test('未建独立模型的景点保留附近建筑，远离镜头的网格不绘制', () => {
  const rows = [[5, [0, 0, 100, 0, 100, 30, 0, 30]], [12, [20000, 0, 20100, 0, 20100, 30, 20000, 30]]]
  const layer = createBuildings(rows, {}, () => 1, [{ id: 'autumn-water', x: 0, z: 0 }])
  assert.equal(layer.root.userData.count, 2)
  assert.equal(layer.blocked(5, 1), true)
  layer.update(0, 0, 40)
  const chunks = layer.root.children[1].children
  assert.equal(chunks.filter(chunk => chunk.visible).length, 1)
  layer.update(2005, 1, 40, true)
  assert.equal(chunks.filter(chunk => chunk.visible).length, 1)
  assert.equal(displayBuildingHeight(12, { width: 5, depth: 1 }), 12)
  assert.ok(displayBuildingHeight(5, { width: 5, depth: 1 }) > 5)
  assert.equal(displayBuildingHeight(5, { width: 1, depth: 1 }), 5)
  layer.dispose()
})
