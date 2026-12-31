import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { createCrownGeometry, createGreenTrees, indexGreenTrees, nearbyGreenTrees } from '../src/views/nanchang/green-trees.js'
import { parseCampusCityKit } from '../src/views/city-life/campus-kit.js'

test('南昌示意树木按米制坐标索引，避让地标并限制近景数量', () => {
  const cells = indexGreenTrees([[0, 0, 1], [10, 0, 2], [20, 0, 3], [700, 0, 4], [NaN, 0, 5]])
  const boxes = [{ minX: -.1, maxX: .1, minZ: -.1, maxZ: .1 }]
  assert.deepEqual(nearbyGreenTrees(cells, 0, 0, boxes, 5, 2).map(tree => tree.seed), [2, 3])
  assert.deepEqual(nearbyGreenTrees(cells, 0, 0, [], 1.1, 1).map(tree => tree.seed), [1])
})

test('南昌示意树实例贴合地形，远景持续显示并避让地标', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => ({ ok: true, json: async () => [[0, 0, 1], [10, 0, 2]] })
  try {
    const layer = createGreenTrees((x, z) => x + z + 4, { loadKit: async () => null })
    await layer.load()
    assert.equal(layer.hasTreeNear(0, 0, .1), true)
    assert.equal(layer.hasTreeNear(5, 5, .1), false)
    layer.update(0, 0, 0)
    assert.equal(layer.root.children.length, 7)
    assert.equal(layer.root.children[0].count, 2)
    assert.equal(layer.root.children.slice(1, 4).reduce((total, mesh) => total + mesh.count, 0), 2)
    assert.equal(layer.root.children[0].visible, true)
    const far = layer.root.children[4]
    assert.equal(far.children.reduce((sum, mesh) => sum + mesh.count, 0), 0)
    layer.update(0, 0, 100)
    assert.equal(layer.root.children[0].visible, false)
    assert.equal(far.visible, true)
    assert.equal(far.children.reduce((sum, mesh) => sum + mesh.count, 0), 2)
    layer.update(0, 0, 0, [{ minX: -1, maxX: 2, minZ: -1, maxZ: 1 }])
    assert.equal(layer.root.children[0].count, 0)
    assert.equal(far.children.reduce((sum, mesh) => sum + mesh.count, 0), 0)
    layer.dispose()
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('园区树木与路灯按场景单位贴地并替换近景实例', async () => {
  const bytes = await readFile(new URL('../src/views/city-life/assets/campus-streets.glb', import.meta.url))
  const originalFetch = globalThis.fetch
  globalThis.fetch = async path => ({ ok: true, json: async () => path.includes('amenities')
    ? { trees: [], lamps: [[10, 0, 0]] } : [[0, 0, 0], [20, 0, 1]] })
  try {
    const layer = createGreenTrees(() => 4, { loadKit: () => parseCampusCityKit(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)) })
    await layer.load()
    layer.update(0, 0, 0)
    const campus = layer.root.children[6]
    const camphor = campus.children.find(mesh => mesh.name === 'camphor')
    const lantern = campus.children.find(mesh => mesh.name === 'lantern')
    assert.equal(camphor.count, 1)
    assert.equal(lantern.count, 1)
    assert.equal(layer.root.children[0].count, 1)
    assert.equal(layer.root.children[5].count, 0)
    const matrix = new T.Matrix4(), position = new T.Vector3(), scale = new T.Vector3(), rotation = new T.Quaternion()
    camphor.getMatrixAt(0, matrix)
    matrix.decompose(position, rotation, scale)
    assert.ok(Math.abs(position.y - 4) < 1e-5)
    assert.ok(scale.y > 0 && scale.y < .1)
    layer.update(0, 0, 100)
    assert.equal(camphor.count, 0)
    assert.equal(lantern.count, 0)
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
