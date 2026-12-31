import test from 'node:test'
import assert from 'node:assert/strict'
import { createCrownGeometry, createGreenTrees, indexGreenTrees, nearbyGreenTrees } from '../src/views/nanchang/green-trees.js'

test('南昌示意树木按米制坐标索引，避让地标并限制近景数量', () => {
  const cells = indexGreenTrees([[0, 0, 1], [10, 0, 2], [20, 0, 3], [700, 0, 4], [NaN, 0, 5]])
  const boxes = [{ minX: -.1, maxX: .1, minZ: -.1, maxZ: .1 }]
  assert.deepEqual(nearbyGreenTrees(cells, 0, 0, boxes, 5, 2).map(tree => tree.seed), [2, 3])
  assert.deepEqual(nearbyGreenTrees(cells, 0, 0, [], 1.1, 1).map(tree => tree.seed), [1])
})

test('南昌示意树实例贴合地形，远景隐藏并释放资源', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => ({ ok: true, json: async () => [[0, 0, 1], [10, 0, 2]] })
  try {
    const layer = createGreenTrees((x, z) => x + z + 4)
    await layer.load()
    layer.update(0, 0, 0)
    assert.equal(layer.root.children.length, 4)
    assert.equal(layer.root.children[0].count, 2)
    assert.equal(layer.root.children.slice(1).reduce((total, mesh) => total + mesh.count, 0), 2)
    assert.equal(layer.root.children[0].visible, true)
    layer.update(0, 0, 100)
    assert.equal(layer.root.children[0].visible, false)
    layer.update(0, 0, 0, [{ minX: -1, maxX: 2, minZ: -1, maxZ: 1 }])
    assert.equal(layer.root.children[0].count, 0)
    layer.dispose()
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('南昌树冠共享多团簇几何，包含明暗顶点与不同树形', () => {
  const shapes = [0, 1, 2].map(createCrownGeometry)
  try {
    for (const geometry of shapes) {
      const colors = geometry.getAttribute('color').array
      assert.ok(geometry.getAttribute('position').count >= 6 * 20 * 3)
      assert.ok(Math.max(...colors) - Math.min(...colors) > .15)
    }
    assert.notDeepEqual(shapes[0].getAttribute('position').array, shapes[1].getAttribute('position').array)
    const cells = indexGreenTrees([[8, 0, 1], [20, 0, 2]])
    const boxes = [{ minX: 0, maxX: 0, minZ: 0, maxZ: 0 }]
    assert.deepEqual(nearbyGreenTrees(cells, 0, 0, boxes, 5, 10, 1.1).map(tree => tree.seed), [2])
  } finally {
    shapes.forEach(geometry => geometry.dispose())
  }
})
