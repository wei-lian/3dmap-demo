import test from 'node:test'
import assert from 'node:assert/strict'
import { createStreetFurniture, furniturePrototype, KINDS } from '../src/views/city-life/street-furniture.js'

test('街边设施模型具有有效的位置、法线与颜色', () => {
  for (const kind of KINDS) {
    const geometry = furniturePrototype(kind)
    const position = geometry.getAttribute('position')
    assert.ok(position.count > 0)
    assert.equal(geometry.getAttribute('normal').count, position.count)
    assert.equal(geometry.getAttribute('color').count, position.count)
    geometry.dispose()
  }
})

test('两点道路生成可重复的设施并避让建筑和交叉道路', () => {
  const roads = [
    { path: [[0, 0], [200, 0]], rank: 4, half: 4 },
    { ax: 100, az: -30, bx: 100, bz: 30, rank: 4, half: 4 }
  ]
  const settings = { roads, heightAt: () => 3, buildings: [[[4, -10], [12, -10], [12, 10], [4, 10]]], kinds: ['bench', 'bin'] }
  const a = createStreetFurniture(settings), b = createStreetFurniture(settings)
  assert.ok(a.items.length > 0)
  assert.deepEqual(a.items, b.items)
  assert.ok(a.items.every(item => item.y === 3 && !(item.x > 2 && item.x < 14 && Math.abs(item.z) < 12)))
  assert.ok(a.items.every(item => Math.abs(item.x - 100) > 4 || Math.abs(item.z) > 30))
  a.update(0, 0, 20)
  a.dispose(); b.dispose()
  assert.equal(a.root.children.length, 0)
})

test('碰撞回调可以关闭全部设施', () => {
  const layer = createStreetFurniture({ roads: [{ ax: 0, az: 0, bx: 100, bz: 0, rank: 3 }], blocked: () => true })
  assert.equal(layer.items.length, 0)
  layer.dispose()
})
