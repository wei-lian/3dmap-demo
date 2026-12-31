import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3 } from 'three'
import { createDetailedLandmark, DETAILED_LANDMARK_IDS } from '../src/views/nanchang/landmarks.js'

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
