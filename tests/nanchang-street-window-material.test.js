import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { clipCityUnderStreet } from '../src/views/nanchang/street-window.js'

test('共用园区材质只注入一次街景裁剪', () => {
  const material = new T.MeshLambertMaterial()
  const first = new T.Vector4(0, 0, 32, 1), second = new T.Vector4(1, 2, 32, 1)
  const root = new T.Group()
  root.add(new T.Mesh(new T.BoxGeometry(), material))
  clipCityUnderStreet(root, first)
  clipCityUnderStreet(root, second)
  const shader = { uniforms: {}, vertexShader: '#include <project_vertex>',
    fragmentShader: '#include <clipping_planes_fragment>' }
  material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.streetWindow.value, second)
  assert.equal(shader.vertexShader.match(/varying vec2 vStreetWindowXZ/g).length, 1)
  assert.equal(shader.fragmentShader.match(/uniform vec4 streetWindow/g).length, 1)
  root.children[0].geometry.dispose()
  material.dispose()
})
