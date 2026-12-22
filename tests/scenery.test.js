import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, Matrix4, Vector3 } from 'three'
import { getCampus } from '../src/views/campus/campus-data.js'
import { siteClearance } from '../src/views/campus/nanshan/grounds.js'
import { landscape, createPedestrian } from '../src/views/campus/models.js'

test('南山树阵使用两种镂空树冠，树干避让道路和建筑', () => {
  const scene = new Group(), campus = getCampus('nanshan')
  landscape(scene, campus)
  for (const name of ['阔叶树冠', '针叶树冠']) {
    const crown = scene.getObjectByName(name)
    assert.ok(crown.isInstancedMesh && crown.count > 0)
    const pixels = crown.material.map.image.data
    const alpha = pixels.filter((_, i) => i % 4 === 3)
    assert.ok(alpha.includes(0) && alpha.includes(255))
    assert.ok(crown.material.alphaTest > 0)
  }
  const trunks = scene.getObjectByName('树干与分枝')
  const clearance=siteClearance(campus)
  const pose = new Matrix4(), p = new Vector3()
  for (let i = 0; i < trunks.count; i++) {
    trunks.getMatrixAt(i, pose)
    p.set(0, -.5, 0).applyMatrix4(pose)
    assert.ok(clearance(p.x,p.z)>0)
    for (const [j,[[x, z], [u, v]]] of campus.streets.entries()) {
      const roadWidth=campus.roadInfo[j].width
      const dx = u - x, dz = v - z
      const t = Math.max(0, Math.min(1, ((p.x - x) * dx + (p.z - z) * dz) / (dx * dx + dz * dz)))
      assert.ok(Math.hypot(p.x - x - t * dx, p.z - z - t * dz) > roadWidth / 2)
    }
    for (const b of campus.buildings) {
      assert.ok(Math.abs(p.x - b.x) > b.w / 2 || Math.abs(p.z - b.center) > b.d / 2)
    }
  }
})

test('行人各相位有一只脚落地，没有脚底穿过路面', () => {
  for (let i = 0; i < 3; i++) {
    const { root, walk } = createPedestrian(i)
    const bounds = new Box3()
    for (let frame = 0; frame < 48; frame++) {
      walk(frame / 48)
      bounds.makeEmpty()
      root.updateMatrixWorld()
      for (const part of root.children) {
        if (!part.material.transparent) bounds.expandByObject(part, true)
      }
      assert.ok(Math.abs(bounds.min.y) < .03)
    }
  }
})
