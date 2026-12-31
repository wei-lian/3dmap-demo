import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createNanchangStreetScene } from '../src/views/nanchang/street-scene.js'

test('street workshop uses local metres and converts back to the city scene', () => {
  const cityData = {
    roads: [[4, [-400, 0, 400, 0]], [4, [0, -400, 0, 400]]],
    names: [['测试路', 4, [-400, 0, 400, 0]]], streams: [], lakes: []
  }
  const buildings = [[12, [20, 20, 40, 20, 40, 40, 20, 40, 20, 20]]]
  const scene = createNanchangStreetScene({ road: { name: '测试路', x: 0, z: 0 },
    cityData, buildings, blocks: new ArrayBuffer(0), places: [] })
  assert.deepEqual(scene.center, { x: 0, z: 0 })
  assert.deepEqual(scene.toLocal(...Object.values(scene.toScene(12, -34))), { x: 12, z: -34 })
  assert.equal(scene.blocked(30, 30), true)
  assert.equal(scene.blocked(0, 0), false)
  assert.equal(scene.blocked(330, 0), true)
  assert.ok(scene.root.children.length > 0)
  assert.ok(scene.views.length > 0)
  assert.ok(scene.stops.length > 0)
})

test('a named Nanchang road builds from the compiled city files', () => {
  const read = name => readFileSync(new URL(`../public/nanchang/${name}`, import.meta.url))
  const cityData = JSON.parse(read('city.json'))
  const entry = cityData.names.find(([name]) => name === '八一大道') || cityData.names[500]
  const scene = createNanchangStreetScene({ road: { name: entry[0], rank: entry[1] }, cityData,
    buildings: JSON.parse(read('buildings.json')), blocks: read('blocks.bin'),
    plots: JSON.parse(read('landuse.json')) })
  assert.ok(scene.root.children.length > 0)
  assert.ok(scene.stops.length > 0)
  assert.ok(Number.isFinite(scene.center.x) && Number.isFinite(scene.center.z))
  const local = scene.toLocal(...Object.values(scene.toScene(20, 30)))
  assert.ok(Math.abs(local.x-20) < 1e-8 && Math.abs(local.z-30) < 1e-8)
})
