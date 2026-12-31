import test from 'node:test'
import assert from 'node:assert/strict'
import { drawWalkPlan, walkPlanData } from '../src/views/nanchang/walk-plan.js'

test('南昌漫游小地图使用米制路网、建筑与绿地并将角色居中', () => {
  const data = walkPlanData({ roads: [[1, [-20, 0, 20, 0]]], streams: [], lakes: [] },
    [[8, [-10, -10, 10, -10, 10, 10, -10, 10]]],
    [['park', [[-40, -40, 40, -40, 40, 40, -40, 40]]]])
  assert.deepEqual(data.roads[0].bounds, [-20, 0, 20, 0])
  const calls = []
  const ctx = new Proxy({}, { get: (t, k) => t[k] || ((...args) => calls.push([k, ...args])),
    set: (t, k, v) => { t[k] = v; return true } })
  drawWalkPlan(ctx, data, 0, 0, [{ x: 0, z: 0 }])
  assert.ok(calls.some(([name, x, y]) => name === 'arc' && x === 200 && y === 200))
  assert.ok(calls.some(([name]) => name === 'lineTo'))
})
