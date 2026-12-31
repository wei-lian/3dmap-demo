import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { prepareParkLayout, fitParkLayout } from '../src/views/nanchang/park-layout.js'
import { createNanchangParkLayer } from '../src/views/nanchang/park-layer.js'

test('公园布局避开水域内环、道路和地标预留区', () => {
  const outer = [0,0, 160,0, 160,160, 0,160]
  const hole = [100,0, 160,0, 160,50, 100,50]
  const rows = prepareParkLayout({ areas: [['park', [outer, hole]]], buildings: [], blocks: null,
    cityData: { roads: [[1, [0,0, 0,160]]], streams: [], lakes: [] }, reservations: [[0,130,60,160]] })
  assert.ok(rows.length > 0)
  for (const { x, z } of rows) {
    assert.ok(x > 14)
    assert.ok(!(x >= 100 && z <= 50))
    assert.ok(!(x <= 60 && z >= 130))
  }
})

test('公园设施按米制坐标贴地，远离时隐藏并支持模型回退', () => {
  const placements = [{ name: 'bench', x: 100, z: 20, angle: 0, sx: .17, sy: .21, sz: .22 }]
  assert.equal(fitParkLayout(placements, () => NaN).length, 0)
  assert.equal(fitParkLayout(placements, (x, z) => x * 100).length, 0)
  const layer = createNanchangParkLayer(placements, () => 4, null)
  layer.update(10, 2, 0)
  assert.equal(layer.root.visible, true)
  layer.root.updateMatrixWorld(true)
  const mesh = layer.root.getObjectByName('bench')
  assert.equal(mesh.count, 1)
  const matrix = new T.Matrix4(), point = new T.Vector3()
  mesh.getMatrixAt(0, matrix)
  mesh.geometry.computeBoundingBox()
  mesh.geometry.boundingBox.getCenter(point)
  point.y = mesh.geometry.boundingBox.min.y
  point.applyMatrix4(matrix).applyMatrix4(mesh.matrixWorld)
  assert.ok(point.distanceTo(new T.Vector3(10, 4, 2)) < 1e-5)
  layer.update(10, 2, 200)
  assert.equal(layer.root.visible, false)
  layer.dispose()
  const blocked = createNanchangParkLayer(placements, () => 4, null, () => true)
  blocked.update(10, 2, 0)
  assert.equal(blocked.root.getObjectByName('bench'), undefined)
  blocked.dispose()
})
