import test from 'node:test'
import assert from 'node:assert/strict'
import { createBuildings, centerAndExtent, displayBuildingHeight, buildingRoofStyle } from '../src/views/nanchang/buildings.js'

test('南昌建筑轮廓统一按十米级场景坐标缩放', () => {
  const footprint = centerAndExtent([0, 0, 100, 0, 100, 50, 0, 50, 0, 0])
  assert.deepEqual(footprint.points[0], [0, 0])
  assert.equal(footprint.cx, 5)
  assert.equal(footprint.cz, 2.5)
  assert.equal(footprint.width, 10)
  assert.equal(footprint.depth, 5)
})

test('低层斜屋顶仅用于小型四边形，其余保持平顶', () => {
  const feature = { cx: 0, cz: 0, width: 2, depth: 1, height: 8, points: [[0,0],[2,0],[2,1],[0,1]] }
  assert.equal(buildingRoofStyle(feature), 'pitched')
  assert.equal(buildingRoofStyle({ ...feature, height: 25 }), 'flat-detailed')
  assert.equal(buildingRoofStyle({ ...feature, points: [...feature.points, [0,.5]] }), 'flat-detailed')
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

test('远景建筑使用与近景相同的米制比例', () => {
  const layer = createBuildings([[20, [250,250,350,250,350,350,250,350]]], {}, () => 2)
  // 远景现在沿真实 footprint 生成合并网格，不再使用 InstancedMesh。
  // 通过包围盒验证相同的十米级场景比例，避免把实现类型写死在测试里。
  const far = layer.root.children[0]
  far.geometry.computeBoundingBox()
  const bounds = far.geometry.boundingBox
  assert.deepEqual(bounds.min.toArray(), [25, 2, 25])
  assert.deepEqual(bounds.max.toArray(), [35, 4, 35])
  layer.dispose()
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

test('坡地建筑墙基延伸到轮廓最低处且屋顶保持水平', () => {
  const layer = createBuildings([[20, [250, 250, 350, 250, 350, 350, 250, 350]]], {}, x => x / 10)
  const geometry = layer.root.children[0].geometry
  geometry.computeBoundingBox()
  assert.equal(geometry.boundingBox.min.y, 2.5)
  assert.equal(geometry.boundingBox.max.y, 5)
  layer.dispose()
})

test('第一视角移动时远处建筑保留，近景与远景不重复', () => {
  const layer = createBuildings([
    [20, [0, 0, 100, 0, 100, 100, 0, 100]],
    [20, [20000, 0, 20100, 0, 20100, 100, 20000, 100]]
  ], {}, () => 2)
  const [far, near] = layer.root.children
  function farXs() {
    const { index, attributes, drawRange } = far.geometry
    return Array.from({ length: drawRange.count }, (_, i) => attributes.position.getX(index.getX(i)))
  }
  layer.update(0, 0, 0, true)
  assert.equal(near.children.filter(chunk => chunk.visible).length, 1)
  assert.ok(far.visible && farXs().every(x => x >= 2000))
  layer.update(2000, 0, 0, true)
  assert.equal(near.children.filter(chunk => chunk.visible).length, 1)
  assert.ok(far.visible && farXs().every(x => x <= 10))
  layer.update(0, 0, 8000)
  assert.equal(far.geometry.drawRange.count, far.geometry.attributes.position.count)
  layer.dispose()
})
