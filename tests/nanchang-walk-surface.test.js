import test from 'node:test'
import assert from 'node:assert/strict'
import { createWalkSurface, nearestWalkStreet } from '../src/views/nanchang/walk-surface.js'
import { surfaceRoadLabelPoints } from '../src/views/nanchang/road-labels.js'

test('街道漫游沿地面道路定位，避开隧道与铁路', () => {
  const names = [
    ['隧道', 2, [0, 0, 100, 0]], ['铁路', 8, [0, 0, 100, 0]],
    ['中山路', 4, [0, 20, 100, 20]]
  ]
  const road = nearestWalkStreet(names, 4, 1)
  assert.equal(road.name, '中山路')
  assert.equal(road.x, 4)
  assert.equal(road.z, 2)
  assert.equal(road.tx, 1)
  assert.equal(road.tz, 0)
  assert.equal(nearestWalkStreet(names, 4, 1, '不存在'), null)
  assert.ok(surfaceRoadLabelPoints(names).every(p => p.name === '中山路'))
})

test('漫游限制市界和水域并保留地图道路跨水通行', () => {
  const square = (x, z, w) => [x, z, x + w, z, x + w, z + w, x, z + w]
  const pass = createWalkSurface({
    districts: { 城区: [square(0, 0, 100)] },
    lakes: [[square(30, 30, 40)]], streams: [],
    roads: [[4, [0, 50, 100, 50]]]
  })
  assert.equal(pass(1, 1), true)
  assert.equal(pass(11, 1), false)
  assert.equal(pass(5, 4), false)
  assert.equal(pass(5, 5), true)
})
