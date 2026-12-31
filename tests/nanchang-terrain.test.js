import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { perimeterEdges, shadeTerrain } from '../src/views/nanchang/terrain-edge.js'
import { overviewFrame } from '../src/views/nanchang/overview-frame.js'

test('地形侧壁仅沿外边缘生成，保留共享顶点的内部面', () => {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute([
    0, 0, 0, 10, 2, 0, 0, 1, 10, 10, 3, 10
  ], 3))
  geometry.setIndex([0, 2, 1, 1, 2, 3])
  const edges = perimeterEdges(geometry).map(edge => edge.join('-'))
  assert.deepEqual(edges.sort(), ['0-1', '0-2', '1-3', '2-3'])
  assert.equal(shadeTerrain(geometry).getAttribute('color').count, 4)
  geometry.dispose()
})

test('总览取景在不同视口比例下容纳地形顶点', () => {
  const positions = new T.Float32BufferAttribute([
    -900, 20, -300, 800, 70, -300, -900, 30, 500, 800, 100, 500
  ], 3)
  const geometry = new T.BufferGeometry().setAttribute('position', positions)
  geometry.computeBoundingBox()
  for (const [width, height, inset] of [[1440, 900, 320], [800, 1100, 0]]) {
    const frame = overviewFrame(geometry.boundingBox, width, height, inset, 38, positions)
    const camera = new T.PerspectiveCamera(38, (width - inset) / height, 1, 100000)
    camera.position.copy(frame.position)
    camera.lookAt(frame.target)
    camera.updateMatrixWorld()
    for (let i = 0; i < positions.count; i++) {
      const p = new T.Vector3().fromBufferAttribute(positions, i).project(camera)
      assert.ok(Math.abs(p.x) < 1 && Math.abs(p.y) < 1)
    }
  }
  geometry.dispose()
})
