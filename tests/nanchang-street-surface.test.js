import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { finishStreetSurface } from '../src/views/nanchang/street-surface.js'

test('pavement finish reuses street geometry and preserves the depth bias', () => {
  const root = new T.Group(), geometry = new T.PlaneGeometry(10, 10)
  const original = new T.MeshStandardMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetUnits: 8 })
  const pavement = new T.Mesh(geometry, original), buildings = new T.Mesh(geometry, original)
  pavement.name = '路缘与人行道'
  buildings.name = '地图建筑轮廓'
  root.add(pavement, buildings)
  const grain = new T.Texture()
  finishStreetSurface(root, grain)
  assert.equal(pavement.geometry, geometry)
  assert.equal(buildings.material, original)
  assert.notEqual(pavement.material, original)
  assert.equal(pavement.material.polygonOffsetUnits, 8)
  const shader = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <color_fragment>' }
  pavement.material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.streetGrain.value, grain)
  assert.match(shader.vertexShader, /streetPoint=position/)
  assert.match(shader.fragmentShader, /fwidth\(e\)/)
  assert.match(shader.fragmentShader, /floor\(cell.y\)/)
  pavement.material.dispose(); original.dispose(); geometry.dispose(); grain.dispose()
})
