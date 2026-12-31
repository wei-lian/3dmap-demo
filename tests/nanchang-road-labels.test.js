import test from 'node:test'
import assert from 'node:assert/strict'
import { buildRoadLabelPoints, layoutRoadLabels } from '../src/views/nanchang/road-labels.js'

test('南昌街道标签沿公开道路中心线取点并忽略无名和无效道路', () => {
  const points = buildRoadLabelPoints([
    { name: '测试大道', highway: 'primary', points: [[115.89, 28.67], [115.94, 28.67]] },
    { name: '', highway: 'primary', points: [[115.89, 28.67], [115.94, 28.67]] },
    { name: '无效路', highway: 'primary', points: [[115.89, 28.67], [NaN, 28.67]] }
  ])
  assert.ok(points.length > 1)
  assert.ok(points.every(p => p.name === '测试大道' && p.rank === 2 && Number.isFinite(p.x) && Number.isFinite(p.z)))
  assert.ok(points.every(p => Math.abs(p.z - points[0].z) < 1e-8))
})

test('南昌街道标签按视距分级并避开侧栏、控件和其他标签', () => {
  const points = [
    { name: '主路', rank: 1, x: 0, z: 0 },
    { name: '支路', rank: 4, x: 2, z: 0 },
    { name: '重叠路', rank: 2, x: 1, z: 0 },
    { name: '主路', rank: 1, x: 4, z: 0 },
    { name: '远端', rank: 1, x: 2000, z: 0 }
  ]
  const screen = p => [300 + p.x * 5, 160]
  const options = { width: 800, height: 500, distance: 1000, inset: 200, bottom: 80 }
  assert.deepEqual(layoutRoadLabels(points, screen, options).map(p => p.name), ['主路'])
  assert.deepEqual(layoutRoadLabels(points, screen, { ...options, occupied: [[270, 145, 340, 175]] }), [])
  assert.deepEqual(layoutRoadLabels(points, () => [190, 160], options), [])
  assert.deepEqual(layoutRoadLabels(points, screen, { ...options, distance: 6000 }).map(p => p.name), ['主路'])
  assert.ok(layoutRoadLabels([points[1]], screen, { ...options, distance: 200 }).some(p => p.name === '支路'))
})

test('南昌远郊道路使用相机观察中心筛选', () => {
  const point = { name: '县道', rank: 2, x: 12000, z: -9000 }
  const options = { width: 800, height: 500, distance: 500, centerX: point.x, centerZ: point.z }
  assert.equal(layoutRoadLabels([point], () => [400, 200], options).length, 1)
  assert.equal(layoutRoadLabels([point], () => [400, 200], { ...options, centerX: 0 }).length, 0)
})
