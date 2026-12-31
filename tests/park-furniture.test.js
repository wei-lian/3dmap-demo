import test from 'node:test'
import assert from 'node:assert/strict'
import { layoutParkFurniture } from '../src/views/city-life/park-furniture.js'

test('公园家具位于绿地内并避开障碍与陡坡', () => {
  const areas = [
    ['park', [0, 0, 120, 0, 120, 100, 0, 100, 0, 0]],
    ['wood', [200, 0, 300, 0, 300, 100, 200, 100]]
  ]
  const blocked = x => x < 20
  const options = { heightAt: () => 4, blocked }
  const items = layoutParkFurniture(areas, options)
  assert.ok(items.some(item => item.name === 'bench'))
  assert.ok(items.some(item => item.name === 'bin'))
  assert.ok(items.every(({ x, z, y }) => x >= 20 && x < 120 && z > 0 && z < 100 && y === 4))
  assert.deepEqual(items, layoutParkFurniture(areas, options))
  assert.deepEqual(layoutParkFurniture(areas, { blocked: () => true }), [])
  assert.deepEqual(layoutParkFurniture(areas, { heightAt: () => NaN }), [])
  assert.deepEqual(layoutParkFurniture(areas, { heightAt: x => x }), [])
})

test('城市绿地多环数据保留内环空洞', () => {
  const outer = [0, 0, 120, 0, 120, 100, 0, 100, 0, 0]
  const hole = [100, 0, 120, 0, 120, 100, 100, 100, 100, 0]
  const items = layoutParkFurniture([['park', [outer, hole]]])
  assert.ok(items.length > 0)
  assert.ok(items.every(item => item.x < 100))
})
