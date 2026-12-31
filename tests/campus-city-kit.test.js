import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { parseCampusCityKit, createCampusCityLayer, campusCityKitUrl } from '../src/views/city-life/campus-kit.js'

test('园区静态资源可独立加载并按距离切换实例', async () => {
  const bytes = await readFile(campusCityKitUrl)
  const kit = await parseCampusCityKit(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
  for (const name of ['bench', 'bin', 'lantern', 'camphor', 'ginkgo', 'cedar', 'grove', 'courtyard', 'residence', 'shop', 'tower']) {
    assert.ok(kit.get(name).parts.length)
    assert.equal(kit.get(name).bounds.isEmpty(), false)
  }
  const layer = createCampusCityLayer(kit, [
    { name: 'camphor', x: 0, y: 3, z: 0, sx: .4, sy: .4, sz: .4 },
    { name: 'camphor', x: 500, y: 3, z: 0, sx: .4, sy: .4, sz: .4 }
  ])
  layer.update({ x: 0, y: 3, z: 0 }, 100, 1000)
  assert.deepEqual(layer.root.children.map(mesh => mesh.count), [1, 1])
  layer.update({ x: 500, y: 3, z: 0 }, 100, 1000)
  assert.deepEqual(layer.root.children.map(mesh => mesh.count), [1, 1])
  layer.update({ x: 2000, y: 3, z: 0 }, 100, 1000)
  assert.deepEqual(layer.root.children.map(mesh => mesh.count), [0, 0])
  layer.dispose()
  kit.dispose()
})
