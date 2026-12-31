import test from 'node:test'
import assert from 'node:assert/strict'
import { scenicMapSouth } from '../src/views/nanchang/scenic-map-south.js'
import { nanchangPlaces } from '../src/views/nanchang/places.js'

test('南部景区的命名地点具有有效的 WGS84 瓦片坐标', () => {
  for (const [id, { center, stops }] of Object.entries(scenicMapSouth)) {
    assert.ok(nanchangPlaces.some(place => place.id === id), id)
    assert.ok(stops.length > 0, id)
    const points = [center, ...stops]
    assert.equal(new Set(points.map(p => p.name)).size, points.length)
    for (const point of points) {
      assert.match(point.source, /OpenStreetMap/)
      assert.ok(point.name && point.kind)
      const [, x, y] = point.tile.split('-').map(Number)
      const tx = (point.lon + 180) / 360 * 2 ** 14
      const ty = (1 - Math.asinh(Math.tan(point.lat * Math.PI / 180)) / Math.PI) / 2 * 2 ** 14
      assert.ok(tx >= x - .07 && tx <= x + 1.07 && ty >= y - .07 && ty <= y + 1.07, point.name)
    }
  }
})

test('南部景区保留地图上可查到的命名地点', () => {
  const expected = {
    zoo: ['南昌新动物园', '南昌华侨城运动公园'],
    qingyunpu: ['新豫章十景·云谱丹青', '程允贤雕塑艺术馆'],
    yaohu: ['瑶湖森林公园', '瑶湖体育馆'],
    aixihu: ['艾溪湖国家湿地公园', '艾溪湖美书馆'],
    xianghu: ['象湖湿地公园', '新豫章十景·象湖仙踪']
  }
  for (const [id, names] of Object.entries(expected)) {
    const { center, stops } = scenicMapSouth[id]
    assert.ok(names.every(name => [center, ...stops].some(point => point.name === name)), id)
  }
})
