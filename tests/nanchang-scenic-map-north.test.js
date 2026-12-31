import test from 'node:test'
import assert from 'node:assert/strict'
import { scenicMapNorth } from '../src/views/nanchang/scenic-map-north.js'

test('北部及郊野景区的地图标注均保留坐标与来源', () => {
  assert.deepEqual(Object.keys(scenicMapNorth).sort(), ['anjian', 'haihun', 'jinfeng', 'meiling'])
  const ids = new Set()
  for (const [place, group] of Object.entries(scenicMapNorth)) {
    const names = new Set()
    for (const p of [group.center, ...group.stops]) {
      assert.ok(p.name && !names.has(p.name), place)
      names.add(p.name)
      assert.ok(Number.isFinite(p.lon) && p.lon > 115 && p.lon < 117, p.name)
      assert.ok(Number.isFinite(p.lat) && p.lat > 28 && p.lat < 30, p.name)
      assert.equal(p.source, 'OpenStreetMap via OpenFreeMap')
      assert.ok(p.kind && Number.isSafeInteger(p.vectorId) && !ids.has(p.vectorId), p.name)
      ids.add(p.vectorId)
      const [zoom, x, y] = p.tile.split('-').map(Number)
      assert.ok([12, 14].includes(zoom), p.name)
      assert.equal(x, Math.floor((p.lon + 180) / 360 * 2 ** zoom), p.name)
      assert.equal(y, Math.floor((1 - Math.asinh(Math.tan(p.lat * Math.PI / 180)) / Math.PI) * 2 ** (zoom - 1)), p.name)
    }
  }
})

test('缺少独立内部地点的凤凰沟不填入无关标注', () => {
  assert.equal(scenicMapNorth.jinfeng.center.name, '江西省凤凰沟风景区')
  assert.deepEqual(scenicMapNorth.jinfeng.stops, [])
  assert.ok(scenicMapNorth.haihun.stops.some(p => p.name === 'M1海昏侯墓'))
  assert.ok(scenicMapNorth.anjian.stops.some(p => p.name === '黄氏宗祠'))
})
