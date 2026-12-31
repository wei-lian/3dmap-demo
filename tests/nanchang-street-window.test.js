import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { clipCityUnderStreet, placeStreetOnTerrain } from '../src/views/nanchang/street-window.js'

test('street coordinates and elevations follow the city terrain', () => {
  const root = new T.Group()
  const ground = new T.Mesh(new T.PlaneGeometry(), new T.MeshBasicMaterial())
  ground.name = '街坊地表'
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute([0, .94, 0, 10, .94, 0, 0, .94, 10], 3))
  root.add(ground, new T.Mesh(geometry, new T.MeshBasicMaterial()))
  placeStreetOnTerrain({ root, center: { x: 2, z: 3 } }, (x, z) => x * .2 + z * .1)
  assert.equal(root.children.length, 1)
  const p = geometry.getAttribute('position')
  assert.ok(Math.abs(root.position.x + p.getX(1) * root.scale.x - 3) < 1e-6)
  assert.ok(Math.abs(root.position.y + p.getY(1) * root.scale.y - (.9 + .002)) < 1e-6)
})

test('city clipping accounts for instancing and shares the window uniform', () => {
  const root = new T.Group(), material = new T.MeshBasicMaterial()
  root.add(new T.InstancedMesh(new T.BoxGeometry(), material, 1))
  const uniform = new T.Vector4(1, 2, 32, 1)
  clipCityUnderStreet(root, uniform)
  const shader = { uniforms: {}, vertexShader: '#include <project_vertex>',
    fragmentShader: '#include <clipping_planes_fragment>' }
  material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.streetWindow.value, uniform)
  assert.match(shader.vertexShader, /instanceMatrix/)
  assert.match(shader.fragmentShader, /discard/)
})
