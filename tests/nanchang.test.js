import test from 'node:test'
import assert from 'node:assert/strict'
import { city, districts, places, streets, panoramas, panoramaSources, verifiedPanoramaScenes, nanchangPlaces, nanchangRoads, nanchangDistricts, project } from '../src/views/nanchang/places.js'
import { tileXY, tileUrl } from '../src/views/nanchang/amap-tiles.js'
import { osmRoads } from '../src/views/nanchang/osm-roads.js'

test('南昌地图资料覆盖城市、区县、景点和主街', () => {
  assert.equal(city.name, '南昌市')
  assert.equal(districts.length, 10)
  assert.equal(places.length, 22)
  assert.equal(streets.length, 17)
  assert.equal(nanchangPlaces.length, places.length)
  assert.equal(nanchangRoads.length, streets.length)
  assert.equal(nanchangDistricts.length, districts.length)
})

test('南昌景点与道路场景坐标可用于 Three.js 聚焦', () => {
  assert.equal(new Set(places.map(place => place.id)).size, places.length)
  for (const place of nanchangPlaces) {
    assert.ok(Number.isFinite(place.x) && Number.isFinite(place.z))
    assert.ok(place.category && place.color && place.height > 0)
    assert.equal(place.panoramaHref, panoramas[0].href)
    assert.equal(place.panoramaCount, panoramas[0].sceneCount)
  }
  for (const road of nanchangRoads) {
    assert.ok(road.length > 0 && road.width > 0)
    assert.ok(Number.isFinite(road.angle))
  }
  assert.deepEqual(project(city.center), [0, 0])
})

test('南昌全景入口保留用户提供的 720 云地址', () => {
  assert.equal(panoramas.length, 1)
  assert.equal(panoramas[0].sceneCount, 198)
  assert.ok(panoramas.every(item => item.href === 'https://www.720yun.com/vr/29028q86x4r'))
})

test('南昌同时保留 360 地图实景入口', () => {
  assert.equal(panoramaSources.length, 2)
  assert.equal(panoramaSources[0].href, panoramas[0].href)
  assert.match(panoramaSources[1].href, /m\.map\.360\.cn\/m\/panorama\/index/)
  assert.match(panoramaSources[1].href, /city=%E5%8D%97%E6%98%8C%E5%B8%82/)
  assert.equal(nanchangPlaces.find(place => place.id === 'tengwang').panorama360Href, 'https://www.kuleiman.com/121841/index.html?m=360')
  assert.equal(nanchangPlaces.find(place => place.id === 'jinfeng').panorama360Href, 'https://720yun.com/t/bc4jkpew5O5?scene_id=4316270')
  assert.equal(nanchangPlaces.find(place => place.id === 'shengjin').panorama360Href, 'https://720yun.com/t/b79jOgyOky4?scene_id=3350304')
  assert.equal(nanchangPlaces.find(place => place.id === 'meiling').panorama360Href, panoramaSources[1].href)
})

test('南昌全景入口保留目录出处、场景名称和位置不确定性', () => {
  for (const [id, scene] of Object.entries(verifiedPanoramaScenes)) {
    const place = nanchangPlaces.find(item => item.id === id)
    assert.equal(place.panorama360SceneName, scene.name)
    assert.equal(place.panorama360DirectoryHref, scene.directoryHref)
    assert.match(scene.directoryHref, /m\.map\.360\.cn\/m\/search\/map_detail\/pid=/)
    assert.ok(scene.sourceCoordinate.every(Number.isFinite))
    assert.match(place.panorama360LocationNote, /目录.*坐标/)
    assert.match(place.panorama360AvailabilityNote, /外部站点/)
  }
  assert.equal(nanchangPlaces.find(place => place.id === 'meiling').panorama360SceneName, '南昌市景点全景目录')
})

test('高德底图瓦片覆盖南昌中心并保留道路样式', () => {
  const tile = tileXY(city.center.lon, city.center.lat, 14)
  assert.ok(tile.x > 13000 && tile.x < 14000)
  assert.ok(tile.y > 6800 && tile.y < 7000)
  assert.match(tileUrl(Math.floor(tile.x), Math.floor(tile.y), 14, 7), /style=7$/)
})

test('南昌市域道路骨架来自公开中心线并覆盖主干路等级', () => {
  assert.ok(osmRoads.length >= 1000)
  assert.ok(new Set(osmRoads.map(road => road.name)).size >= 120)
  assert.ok(osmRoads.some(road => road.name === '南昌大桥'))
  assert.ok(osmRoads.some(road => road.name === '紫阳大道'))
  for (const road of osmRoads.slice(0, 120)) {
    assert.ok(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified'].includes(road.highway))
    assert.ok(road.points.length >= 2 && road.points.every(([lon, lat]) => Number.isFinite(lon) && Number.isFinite(lat)))
  }
})
