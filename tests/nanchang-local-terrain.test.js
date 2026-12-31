import test from 'node:test'
import assert from 'node:assert/strict'
import { terrainPatchSpan, createLocalTerrainLayer } from '../src/views/nanchang/local-terrain.js'
import * as T from 'three'

test('南昌地形近景按固定档位扩大覆盖范围', () => {
  assert.equal(terrainPatchSpan(0), 40)
  assert.equal(terrainPatchSpan(20), terrainPatchSpan(21))
  assert.ok(terrainPatchSpan(200) > terrainPatchSpan(20))
  assert.ok(terrainPatchSpan(200) >= 200 * 3.5)
})

test('南昌近景地表使用同一投影并在卸载时释放资源', async () => {
  const originalDocument = globalThis.document
  const originalFetch = globalThis.fetch
  const calls = []
  const context = new Proxy({}, {
    get: (target, key) => target[key] || ((...args) => calls.push([key, ...args])),
    set: (target, key, value) => { target[key] = value; return true }
  })
  globalThis.document = { createElement: () => ({ getContext: () => context }) }
  globalThis.fetch = async url => ({ ok: true, json: async () => url.includes('landuse')
    ? [['residential', [-50, -50, 50, -50, 50, 50, -50, 50]]]
    : url.includes('buildings') ? [[12, [-20, -20, 20, -20, 20, 20, -20, 20]]]
      : { roads: [[2, [-100, 0, 100, 0]]], streams: [], lakes: [] } })
  try {
    const layer = createLocalTerrainLayer()
    const material = new T.MeshBasicMaterial({ map: new T.Texture() })
    layer.attach(material)
    const shader = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <map_fragment>' }
    material.onBeforeCompile(shader)
    assert.match(shader.fragmentShader, /vMapUv - localFrame.xy/)
    assert.match(shader.vertexShader, /vNanchangGroundMetres = position\.xz \* 10\.0/)
    assert.match(shader.fragmentShader, /ncGroundSurface\(vNanchangGroundMetres, groundPixel\)/)
    assert.match(shader.fragmentShader, /dFdx\(vNanchangGroundMetres\)/)
    assert.equal(layer.update(10, 20, 20), false)
    await layer.load()
    assert.equal(layer.update(10, 20, 20, true), true)
    assert.ok(calls.some(([name]) => name === 'lineTo'))
    assert.equal(calls.filter(([name, rule]) => name === 'clip' && rule === 'evenodd').length, 7)
    assert.ok(Math.abs(shader.uniforms.localFrame.value.x - (.5 + 10 / 14400)) < .001)
    assert.equal(shader.uniforms.localEnabled.value, 1)
    assert.equal(layer.update(10, 20, 5000), false)
    assert.equal(shader.uniforms.localEnabled.value, 0)
    layer.dispose()
    assert.equal(layer.update(0, 0, 20), false)
    material.dispose()
  } finally {
    globalThis.document = originalDocument
    globalThis.fetch = originalFetch
  }
})
