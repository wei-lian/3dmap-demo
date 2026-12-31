import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { tengwangGroundOutline, tengwangSurfaceMasks, TENGWANG_MODEL_SCALE, TENGWANG_CENTER_METRES, TENGWANG_GROUND_RECTS } from '../src/views/nanchang/landmark-footprints.js'
import { clipTengwangRoads } from '../src/views/nanchang/landmark-road-mask.js'

function contains(flat, x, z) {
  let inside = false
  for (let i = 0, j = flat.length - 2; i < flat.length; j = i, i += 2) {
    const ax = flat[i], az = flat[i + 1], bx = flat[j], bz = flat[j + 1]
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside
  }
  return inside
}

test('滕王阁地表遮罩沿模型基座和台阶，保留外侧道路', () => {
  const outline = tengwangGroundOutline(0, 0)
  const scale = TENGWANG_MODEL_SCALE * 10
  const localContains = (x, z) => contains(outline, z * scale, -x * scale)
  assert.equal(contains(outline, 0, 0), true)
  assert.equal(localContains(80, 60), true)
  assert.equal(localContains(34, 106), true)
  assert.equal(localContains(40, 106), false)
  assert.equal(localContains(90, 0), false)
  assert.equal(contains(outline, 100 * scale, 0), true)
  assert.equal(contains(outline, 0, 100 * scale), false)
  assert.equal(tengwangSurfaceMasks.length, 7)
})

test('道路遮罩使用地标局部坐标并保留街景其他材质', () => {
  const root = new T.Group(), source = new T.MeshStandardMaterial(), geometry = new T.BoxGeometry()
  for (const name of ['道路与步道','标线','沿街民居与院落']) {
    const mesh = new T.Mesh(geometry, source)
    mesh.name = name
    root.add(mesh)
  }
  const [cx,cz] = TENGWANG_CENTER_METRES
  clipTengwangRoads(root, { originX: cx+10, originZ: cz-20, street: true })
  assert.notEqual(root.children[0].material, source)
  assert.equal(root.children[0].material, root.children[1].material)
  assert.equal(root.children[2].material, source)
  const shader = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <clipping_planes_fragment>' }
  root.children[0].material.onBeforeCompile(shader)
  assert.deepEqual(shader.uniforms.tengwangFrame.value, [10,-20,1])
  assert.match(shader.vertexShader, /vTengwangXZ/)
  assert.match(shader.fragmentShader, /discard/)
  assert.equal(TENGWANG_GROUND_RECTS.length, 17)
  root.children[0].material.dispose(); source.dispose(); geometry.dispose()
})

test('城市道路的场景单位转换为米', () => {
  const root = new T.Group(), mesh = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial())
  root.add(mesh)
  clipTengwangRoads(root, { sceneUnits: true })
  const shader = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <clipping_planes_fragment>' }
  mesh.material.onBeforeCompile(shader)
  assert.deepEqual(shader.uniforms.tengwangFrame.value, [-TENGWANG_CENTER_METRES[0],-TENGWANG_CENTER_METRES[1],10])
  mesh.geometry.dispose(); mesh.material.dispose()
})
