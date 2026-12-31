import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { districtCover, coverSampler } from '../src/views/shaoxing/landscape.js'
import { cityScenery } from '../src/views/shaoxing/district-detail.js'
import { planting } from '../src/views/shaoxing/street-land.js'
import { buildStreet } from '../src/views/shaoxing/street.js'
import { neighbourhood, touches } from '../src/views/shaoxing/street-plan.js'
import { streets } from '../src/views/shaoxing/terrain.js'
import { walkGround } from '../src/views/shaoxing/walk-ground.js'
import { release } from '../src/views/shaoxing/viewer.js'

const asset = file => readFileSync(new URL('../public/shaoxing/' + file, import.meta.url))
function binary(file) {
  const b = asset(file)
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
}
const city = JSON.parse(asset('city.json'))
const buildings = JSON.parse(asset('buildings.json'))
const blocks = binary('blocks.bin')
const surface = coverSampler(binary('cover.bin'))
city.plots = JSON.parse(asset('landuse.json'))
city.coverAt = districtCover(city.roads, surface)
const roads = new Map(streets(city).map(s => [s.name, s]))

test('植被栅格与街道坐标一致，路网判定只补充未知地类', () => {
  assert.equal(surface(-4804, -15015), 1)
  assert.equal(surface(-72001, 0), 0)
  assert.equal(surface(72000, 0), 0)
  for (const raw of [[], [0], [0, 0, 0], [4, 8, 12]]) {
    assert.throws(() => coverSampler(Uint8Array.from(raw).buffer))
  }
  const x = -1475, z = -21544
  assert.equal(city.coverAt(x, z), 4, '鲁迅中路周边为城镇')
  for (const kind of [1, 2, 3]) {
    assert.equal(districtCover(city.roads, () => kind)(x, z), kind)
  }
  assert.notEqual(city.coverAt(-4484, -14919), 4, '下白线保留田园')
})

test('大轮廓的边缘也不能被林带穿过', () => {
  const area = {
    x: 0, z: 0, streets: [], water: [], wet: () => false, coverAt: () => 1,
    sites: [{cx: 0, cz: 0, ring: [[-150,-60], [150,-60], [150,60], [-150,60]]}]
  }
  const trees = planting(area, [], [])
  assert.ok(trees.length)
  for (const [x,,z] of trees) assert.ok(!touches(area.sites[0].ring, x, z, 2.55))
})

test('拉远、隐藏街坊或离开地图都会取消等待中的近景生成', async () => {
  let renders = 0
  const view = cityScenery([], {height: () => 0, data: city}, new ArrayBuffer(0), () => renders++)
  const near = () => view.update(-4.484, -14.919, .45)
  near()
  assert.ok(view.root.visible)
  view.hide()
  assert.ok(!view.root.visible)
  near()
  view.update(-4.484, -14.919, 36)
  assert.ok(view.root.visible) // 拉远仍显示市域建筑，近景任务被取消。
  assert.ok(view.root.children.filter(child=>child.name==='街坊示意').every(child=>!child.visible))
  near()
  view.dispose()
  await new Promise(resolve => setTimeout(resolve, 180))
  assert.equal(renders, 0)
  assert.equal(view.root.children.length, 0)
})

for (const name of ['下白线', '鲁迅中路', '八字桥直街']) {
  test(name + '沿用地图定位，院落不占用车道、水面及已有轮廓，入口能前进', () => {
    const road = roads.get(name)
    const original = neighbourhood(road, city, buildings, blocks)
    const {root, center, stops} = buildStreet(road, city, buildings, blocks)
    try {
      const {plan, occupied} = root.userData.landscape
      assert.deepEqual(center, [original.x / 1000, original.z / 1000])
      assert.deepEqual(plan.sites.slice(0, original.sites.length), original.sites)
      assert.ok(plan.streets.some(s => s.active && s.distance(0, 0) < 4))
      assert.ok(plan.homes.length > 0)
      assert.ok(root.getObjectByName('临水石栏与桥沿'))
      assert.ok(root.getObjectByName('过街线'))
      assert.ok(plan.lamps.length > 0)
      const lighting = root.getObjectByName('沿街民居与院落').geometry.attributes
      assert.equal(lighting.lightLevel.count, lighting.position.count)
      assert.ok(lighting.lightLevel.array.some(v => v > 0))
      assert.ok(root.getObjectByName('道路与步道').geometry.attributes.lightLevel.array.every(v => v === 0))
      if (name !== '下白线') assert.ok(root.getObjectByName('地图建筑轮廓'))
      for (const {parcel, cx, cz} of plan.homes) {
        assert.ok(![1, 2, 3].includes(city.coverAt(plan.x + cx, plan.z + cz)))
        for (const [x, z] of parcel) {
          assert.ok(!plan.wet(x, z))
          assert.ok(plan.streets.every(s => s.distance(x, z) > s.half))
          assert.ok(original.sites.every(site => !touches(site.ring, x, z, 1)))
        }
      }
      const trees = planting(plan, occupied, stops)
      assert.ok(trees.length)
      assert.ok(trees.every(([x,,z]) => !plan.wet(x, z)))
      const ground = walkGround(root)
      assert.equal(stops.length, 4)
      for (const [label, x, y, z, a,, b] of stops) {
        const start = ground.stand(x, z, y)
        assert.ok(start, label)
        const length = Math.hypot(a - x, b - z)
        const next = ground.advance(start, (a - x) / length, (b - z) / length)
        assert.ok(Math.hypot(next.x - x, next.z - z) >= .85, label)
      }
    } finally {
      release(root)
      root.clear()
    }
  })
}
