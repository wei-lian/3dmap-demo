import test from 'node:test'
import assert from 'node:assert/strict'
import { getCampus, campusNames } from '../src/views/campus/campus-data.js'
import { townPlan, approach, gateRoad, waterfront, corner, riverBanks } from '../src/views/campus/district-layout.js'
import { district } from '../src/views/campus/district.js'
import { guideDistrict } from '../src/views/campus/guide-district.js'
import { spatialIndex } from '../src/views/campus/spatial.js'
import { plan } from '../src/views/campus/paths.js'
import { useItinerary } from '../src/views/campus/use-itinerary.js'

for (const [key, name] of Object.entries(campusNames)) {
  test(name + '校门接到外围道路，街坊避开主楼，河道两岸有桥', () => {
    const campus = getCampus(key)
    const { lots, roads, river } = townPlan(campus)
    assert.ok(roads.some(r => r.bridge) && river.length > 0 && lots.length > 0)
    assert.ok(lots.some(l => l.near && l.park && l.walk.length > 1))
    assert.ok(lots.some(l => l.near && l.oldTown))
    if (key==='hexi' || key==='hedong') {
      const bank = riverBanks(campus)[0]
      for (const p of campus.water[0]) assert.ok(bank.includes(p))
      assert.ok(roads.some(r => r.bridge && r.crossing))
    }
    const connection = approach(campus)[0]
    assert.deepEqual(connection[0], campus.nodes.gate)
    const [x,z] = connection.at(-1)
    assert.ok(roads.some(({a:[u,v],b:[s,t]}) => {
      return Math.abs((x-u)*(t-v)-(z-v)*(s-u)) < .001 && (x-u)*(x-s)+(z-v)*(z-t) <= 0
    }))
    for (const {plots} of lots) for (const {site, floors} of plots) {
      assert.ok(floors > 0 && site.flat().every(Number.isFinite))
      for (const b of campus.buildings) {
        assert.ok(site.every(([x,z]) => Math.abs(b.x-x)>b.w/2 || Math.abs(b.center-z)>b.d/2))
      }
    }
    if (key!=='nanshan') assert.equal(guideDistrict(campus),campus)
  })
}

test('周边模型使用合并几何，昼夜切换窗光和街灯，销毁时释放两套贴图', () => {
  const scene = district(getCampus('nanshan'))
  const facade = scene.root.getObjectByName('街区立面')
  const lamps = scene.root.getObjectByName('街区夜灯')
  for (const obj of scene.root.children) {
    assert.ok(obj.geometry.attributes.position.array.every(Number.isFinite))
  }
  assert.equal(facade.geometry.attributes.position.count,facade.geometry.attributes.uv.count)
  scene.daylight(true)
  assert.equal(lamps.visible,false)
  const day = facade.material.map
  scene.daylight(false)
  const night = facade.material.map
  assert.notEqual(day,night)
  assert.equal(lamps.visible,true)
  const released = new Set()
  for (const texture of [day,night]) texture.addEventListener('dispose', () => released.add(texture))
  scene.dispose()
  assert.equal(released.size,2)
})

test('校外站点只供南山手绘导览，路径沿校门、街道和河岸绘制', () => {
  const base = getCampus('nanshan')
  const guide = guideDistrict(base)
  assert.equal(guide.sites.length,base.sites.length+3)
  assert.equal(guide.buildings,base.buildings)
  assert.equal(base.places.tea,undefined)
  assert.equal(guide.edges.length,guide.streets.length)
  const index = spatialIndex(guide)
  for (const site of guide.sites.filter(p => p.outside)) {
    assert.equal(index.getObjectInfo(index.idOf(site.id)).profile.tour,'river')
    for (const p of base.sites) assert.ok(plan(guide,[p.id,site.id]).meters>0)
  }
  const route = plan(guide,['gate','riverside','bridge'])
  assert.deepEqual(route.visits.map(p=>p.site),['gate','tea','riverside','bridge'])
  const { shore, bridge } = waterfront()
  assert.deepEqual(route.points.map(p=>[p.x,p.z]),[
    ...gateRoad,...[402,635,907,1160].map(z=>corner(1240,z)),...shore,...shore.slice(0,-1).reverse(),bridge
  ])
})

test('校外自选经停、途中改道、到达后续走和滨河导览保持连续', () => {
  const trip = useItinerary(guideDistrict(getCampus('nanshan')))
  assert.ok(trip.changeEnd('bridge'))
  assert.ok(trip.addVia('riverside'))
  trip.distance.value = trip.line.value.distance*.62
  const {x,z} = trip.world.value
  assert.ok(trip.changeEnd('gate'))
  assert.deepEqual([trip.world.value.x,trip.world.value.z],[x,z])
  assert.ok(trip.line.value.visits.some(p=>p.site==='riverside'))
  trip.distance.value=trip.line.value.distance
  assert.ok(trip.startTour('river'))
  assert.deepEqual(trip.stops.value,['gate','tea','bridge','riverside','gate'])
  assert.ok(trip.changeEnd('bridge'))
  trip.distance.value=trip.line.value.distance
  assert.ok(trip.changeEnd('library'))
  assert.equal(trip.first.value,'bridge')
  assert.deepEqual(trip.line.value.visits.slice(0,3).map(p=>p.site),['bridge','tea','gate'])
})
