import test from 'node:test'
import assert from 'node:assert/strict'
import { scenicMapSource, scenicMapStops } from '../src/views/nanchang/scenic-map-stops.js'

test('景区参考点有明确来源且在标注瓦片内', () => {
  assert.match(scenicMapSource.attribution, /OpenStreetMap/)
  for (const { center, stops } of Object.values(scenicMapStops)) {
    assert.ok(stops.length)
    for (const p of [center, ...stops]) {
      assert.ok(p.name && p.kind && p.source.includes('OpenStreetMap'))
      // 这些点可位于景区附近，不能用统一距离判断是否属于景区。
      assert.ok(Number.isFinite(Math.hypot((p.lon-center.lon)*96700,(p.lat-center.lat)*110850)))
      const [,x,y] = p.tile.split('-').map(Number)
      const tx = (p.lon+180)/360 * 2**14
      const ty = (1-Math.asinh(Math.tan(p.lat*Math.PI/180))/Math.PI)/2 * 2**14
      assert.ok(tx >= x-.07 && tx <= x+1.07 && ty >= y-.07 && ty <= y+1.07, p.name)
    }
  }
})

test('四处景区保留已命名的地图地点', () => {
  const expected = {
    badashanren: ['八大山人真迹馆','八大山人研究中心'],
    wanshougong: ['豫章十景·铁柱仙踪','宝庆银楼'],
    'nanchang-ship': ['南昌舰163号'],
    hongya: ['翠岩禅寺','紫清山文旅小镇']
  }
  for (const [id, names] of Object.entries(expected)) {
    assert.ok(names.every(name => scenicMapStops[id].stops.some(p => p.name === name)))
  }
})
