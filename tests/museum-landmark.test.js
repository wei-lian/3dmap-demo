import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createJiangxiMuseum, jiangxiMuseumStops, jiangxiMuseumFootprint } from '../src/views/nanchang/museum-landmark.js'

test('江西省博物馆新馆保留米制建筑轮廓、层高及合并后的外观', () => {
  const model=createJiangxiMuseum()
  try {
    const bounds=new T.Box3().setFromObject(model), size=bounds.getSize(new T.Vector3())
    assert.ok(size.x>140&&size.x<180)
    assert.ok(size.z>140&&size.z<180)
    assert.ok(size.y>30&&size.y<40)
    assert.ok(model.children.length<=12,'静态面按材质合并')
    assert.equal(jiangxiMuseumFootprint.length,8)
    assert.match(model.userData.referenceNotes,/展示估算/)
    assert.match(model.userData.osmReferenceUrl,/874772789/)
    assert.ok(model.children.every(m=>m.geometry.attributes.position.count>0))
  } finally {
    model.traverse(node=>{ if(node.isMesh){node.geometry.dispose();node.material.dispose()} })
  }
})

test('新馆观景点位于建筑外并朝向可见的模型表面', () => {
  const model=createJiangxiMuseum()
  model.updateMatrixWorld(true)
  const ray=new T.Raycaster()
  try {
    assert.ok(jiangxiMuseumStops.length>=4)
    for (const stop of jiangxiMuseumStops) {
      const eye=new T.Vector3(stop.dx,1.62,stop.dz)
      ray.set(new T.Vector3(stop.dx,.02,stop.dz),new T.Vector3(0,1,0))
      assert.equal(ray.intersectObject(model,true).length,0,stop.name+' 应位于建筑外')
      const target=new T.Vector3(stop.targetDx,stop.targetHeight,stop.targetDz)
      ray.set(eye,target.clone().sub(eye).normalize())
      const hit=ray.intersectObject(model,true)[0]
      assert.ok(hit&&hit.distance<eye.distanceTo(target)+3,stop.name+' 应朝向可见立面')
    }
  } finally {
    model.traverse(node=>{ if(node.isMesh){node.geometry.dispose();node.material.dispose()} })
  }
})
