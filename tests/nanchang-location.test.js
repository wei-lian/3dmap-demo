import test from 'node:test'
import assert from 'node:assert/strict'
import { findPlace, nanchangPlaces, placeLocationSources, project, verifiedPanoramaScenes } from '../src/views/nanchang/places.js'

test('地标使用 WGS84 参考点并保留出处与定位精度', () => {
  const points = {
    tengwang: [115.876327, 28.684418],
    shengjin: [115.894974, 28.664260],
    'nanchang-star': [115.845836, 28.659402]
  }
  for (const [id, [lon, lat]] of Object.entries(points)) {
    const place = findPlace(id)
    assert.deepEqual([place.lon, place.lat], [lon, lat])
    assert.equal(place.locationSource.crs, 'WGS84')
    assert.equal(place.locationSource.source, 'OpenStreetMap')
    assert.match(place.locationSource.precision, /未测绘/)
    const rendered = nanchangPlaces.find(item => item.id === id)
    const [x, z] = project(place)
    assert.deepEqual([rendered.x, rendered.z], [x * 100, z * 100])
  }
})

test('滕王阁景区共用主阁导航点并注明独立中心尚未核实', () => {
  const tower = findPlace('tengwang')
  const park = findPlace('wangteng-park')
  assert.deepEqual([park.lon, park.lat], [tower.lon, tower.lat])
  assert.match(park.locationSource.precision, /独立中心未核实/)
})

test('凤凰沟目录坐标仅作近似参考', () => {
  const place = findPlace('jinfeng')
  assert.deepEqual([place.lon, place.lat], verifiedPanoramaScenes.jinfeng.sourceCoordinate)
  assert.equal(placeLocationSources.jinfeng.crs, '未核实')
  assert.match(place.locationSource.precision, /近似/)
})
