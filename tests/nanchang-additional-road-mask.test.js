import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { additionalLandmarkMasks, clipAdditionalLandmarkRoads, clipTengwangRoads } from '../src/views/nanchang/landmark-road-mask.js'
import { nanchangPlaces } from '../src/views/nanchang/places.js'

function contains(ring,x,z) {
  let inside = false
  for (let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const [ax,az]=ring[i], [bx,bz]=ring[j]
    if ((az>z)!==(bz>z) && x<(bx-ax)*(z-az)/(bz-az)+ax) inside=!inside
  }
  return inside
}
const covered = (mask,x,z) => mask.rings.some(ring => contains(ring,x,z))

test('遮罩覆盖博物馆轮廓与万寿宫院落，保留邻近道路', () => {
  const [museum, temple] = additionalLandmarkMasks
  for (const [mask,id] of [[museum,'jiangxi-museum'],[temple,'wanshougong']]) {
    const place = nanchangPlaces.find(p=>p.id===id)
    assert.deepEqual(mask.center,[place.x,place.z])
  }
  assert.equal(covered(museum,0,0),true)
  assert.equal(covered(museum,300,300),false)
  assert.equal(covered(temple,0,-9),true)
  assert.equal(covered(temple,-13,1),true)
  assert.equal(covered(temple,0,13),true)
  assert.equal(covered(temple,20,0),false)
})

test('街景只替换道路材质，支持材质数组与重复调用', () => {
  const root = new T.Group(), geometry = new T.BoxGeometry(), material = new T.MeshStandardMaterial()
  for (const name of ['道路与步道','标线','沿街民居与院落']) {
    const mesh = new T.Mesh(geometry, [material,material]); mesh.name=name; root.add(mesh)
  }
  clipAdditionalLandmarkRoads(root,{street:true})
  const masked = root.children[0].material[0]
  assert.notEqual(masked,material)
  assert.equal(root.children[0].material[1],masked)
  assert.equal(root.children[1].material[0],masked)
  assert.equal(root.children[2].material[0],material)
  clipAdditionalLandmarkRoads(root,{street:true})
  assert.equal(root.children[0].material[0],masked)
  masked.dispose(); material.dispose(); geometry.dispose()
})

test('世界坐标遮罩保留已有着色器并处理实例变换', () => {
  const root = new T.Group(), geometry = new T.BoxGeometry(), material = new T.MeshStandardMaterial()
  material.onBeforeCompile = shader => { shader.uniforms.existing = {value:1} }
  material.customProgramCacheKey = () => 'existing'
  const mesh = new T.InstancedMesh(geometry,material,2); root.add(mesh)
  clipTengwangRoads(root,{sceneUnits:true})
  clipAdditionalLandmarkRoads(root)
  const shader = { uniforms:{}, vertexShader:'#include <begin_vertex>\n#include <project_vertex>',
    fragmentShader:'#include <clipping_planes_fragment>' }
  mesh.material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.existing.value,1)
  assert.ok(shader.uniforms.tengwangFrame)
  assert.match(shader.vertexShader,/instanceMatrix \* additionalPosition/)
  assert.match(shader.vertexShader,/modelMatrix \* additionalPosition/)
  assert.match(shader.fragmentShader,/landmarkLocal0/)
  assert.match(shader.fragmentShader,/landmarkLocal1/)
  assert.match(shader.fragmentShader,/discard/)
  assert.match(mesh.material.customProgramCacheKey(),/tengwang-road-mask.*additional-landmark-road-mask/)
  mesh.material.dispose(); material.dispose(); geometry.dispose()
})
