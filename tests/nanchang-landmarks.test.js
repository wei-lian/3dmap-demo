import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3 } from 'three'
import { createDetailedLandmark, DETAILED_LANDMARK_IDS } from '../src/views/nanchang/landmarks.js'
import { findPlace } from '../src/views/nanchang/places.js'

test('已建模景点具有有效的三维边界，未建模景点不生成通用建筑', () => {
  for (const id of DETAILED_LANDMARK_IDS) {
    const model = createDetailedLandmark(id)
    const size = new Box3().setFromObject(model).getSize(new Vector3())
    assert.ok([size.x, size.y, size.z].every(value => Number.isFinite(value) && value > 0))
    assert.ok(model.userData.precision.includes('展示级'))
    model.traverse(node => {
      if (!node.isMesh) return
      node.geometry.dispose()
      node.material.dispose()
    })
  }
  assert.equal(createDetailedLandmark('meiling'), null)
})

test('景观模型按地图比例换算后的高度与公开资料接近', () => {
  const dimensions = [
    ['tengwang', .036, 57.5],
    ['shengjin', .025, 50.86],
    ['nanchang-star', .036, 160],
    ['bayi-square', .036, 53.6]
  ]
  for (const [id, scale, height] of dimensions) {
    const model = createDetailedLandmark(id)
    const bounds = new Box3().setFromObject(model)
    const metres = bounds.getSize(new Vector3()).y * scale * 10
    assert.ok(Math.abs(metres - height) / height < .1, `${id} 高度 ${metres}m`)
    assert.ok(model.userData.referenceUrl.startsWith('https://'))
    model.traverse(node => {
      if (!node.isMesh) return
      node.geometry.dispose()
      node.material.dispose()
    })
  }
})

test('八一起义纪念馆保留院落立面、米制边界和定位出处', () => {
  const model = createDetailedLandmark('bayi-museum')
  const bounds = new Box3().setFromObject(model)
  const size = bounds.getSize(new Vector3())
  assert.ok(Math.abs(size.x - 48.74) < .02)
  assert.ok(Math.abs(size.z - 27.32) < .02)
  assert.ok(Math.abs(size.y - 25.05) < .02)
  assert.ok(bounds.max.z > -bounds.min.z, '入口面朝 +Z')
  assert.ok(model.children.length <= 16, '静态细节按材质合并')
  assert.match(model.userData.referenceNotes, /尺寸为展示估算/)
  assert.match(model.userData.referenceUrl, /^https:\/\//)
  const place = findPlace('bayi-museum')
  assert.deepEqual([place.lon, place.lat], [115.8846098, 28.6780648])
  assert.equal(place.locationSource.crs, 'WGS84')
  assert.equal(place.locationSource.source, 'OpenStreetMap')
  assert.match(place.locationSource.precision, /未测绘/)
  model.traverse(node => {
    if (!node.isMesh) return
    node.geometry.dispose()
    node.material.dispose()
  })
})
