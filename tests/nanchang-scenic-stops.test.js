import test from 'node:test'
import assert from 'node:assert/strict'
import { scenicStops, scenicStopsFor } from '../src/views/nanchang/scenic-stops.js'
import { scenicMapStops } from '../src/views/nanchang/scenic-map-stops.js'
import { scenicMapNorth } from '../src/views/nanchang/scenic-map-north.js'
import { scenicMapSouth } from '../src/views/nanchang/scenic-map-south.js'
import { nanchangPlaces, project } from '../src/views/nanchang/places.js'
import { createDetailedLandmark } from '../src/views/nanchang/landmarks.js'
import { landmarkObstacles, insideLandmarkObstacles } from '../src/views/nanchang/landmark-collision.js'
import { TENGWANG_MODEL_SCALE } from '../src/views/nanchang/landmark-footprints.js'

test('scenic viewpoints are outside the authored ground obstacles', () => {
  for (const [id, stops] of Object.entries(scenicStops)) {
    const model = createDetailedLandmark(id)
    assert.ok(model, id)
    model.scale.setScalar(['bayi-museum', 'jiangxi-museum', 'wanshougong'].includes(id) ? .1 : id === 'shengjin' ? .025 : TENGWANG_MODEL_SCALE)
    const obstacles = landmarkObstacles(model, 0)
    for (const stop of stops) {
      assert.equal(insideLandmarkObstacles(obstacles, stop.dx, stop.dz), false, `${id}: ${stop.name}`)
    }
  }
})

test('地图参考地点按城市投影转换为景区局部坐标', () => {
  for (const [id, mapped] of Object.entries({ ...scenicMapStops, ...scenicMapNorth, ...scenicMapSouth })) {
    const place = nanchangPlaces.find(item => item.id === id)
    assert.ok(place, id)
    const stops = scenicStopsFor(place).filter(stop => stop.mapPoint)
    const points = scenicStops[id] ? mapped.stops : [mapped.center, ...mapped.stops]
    assert.equal(stops.length, points.length)
    const [px, pz] = project(place)
    for (const [i, point] of points.entries()) {
      const [x, z] = project(point)
      const stop = stops[i]
      assert.equal(stop.name, point.name)
      assert.equal(stop.mapPoint, true)
      assert.ok(Math.abs(stop.dx - (x - px) * 100) < 1e-7, point.name)
      assert.ok(Math.abs(stop.dz - (z - pz) * 100) < 1e-7, point.name)
      assert.equal(stop.targetDx, stop.dx)
      assert.equal(stop.targetDz, stop.dz)
    }
  }
})

test('已建模地点优先使用模型观景点，未知地点没有观景点', () => {
  assert.equal(scenicStopsFor({ id: 'jiangxi-museum' }), scenicStops['jiangxi-museum'])
  assert.equal(scenicStopsFor({ id: 'wangteng-park' }), scenicStops.tengwang)
  assert.ok(scenicStopsFor(nanchangPlaces.find(place => place.id === 'wanshougong')).some(stop => stop.name === '万寿宫山门'))
  assert.deepEqual(scenicStopsFor({ id: 'unknown' }), [])
  assert.deepEqual(scenicStopsFor(null), [])
})

test('named Tengwang pavilions use the corresponding modelled wings', () => {
  const stops = scenicStops.tengwang
  assert.equal(scenicStops['wangteng-park'], stops)
  for (const [name, side] of [['挹翠亭', -1], ['压江亭', 1]]) {
    const stop = stops.find(item => item.name === name)
    assert.ok(stop)
    assert.equal(stop.targetDx, 0)
    assert.ok(Math.abs(stop.targetDz - side * 120 * TENGWANG_MODEL_SCALE) < 1e-6)
    assert.ok(stop.targetHeight > 0)
  }
})
