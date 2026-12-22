import test from 'node:test'
import assert from 'node:assert/strict'
import { getCampus, campusNames, reading, itineraries } from '../src/views/campus/campus-data.js'
import { createExplorer, spatialIndex } from '../src/views/campus/spatial.js'
import { sampleInterval, samples, trendOption, windows } from '../src/views/campus/device-history.js'

const tick = 137
const epoch = Date.UTC(2026, 5, 14, 4, 20, 0)

function allObjects(index) {
  const objects = []
  for (const id of index.roads.map(row => row.id).concat(index.facilities.map(row => row.id))) {
    objects.push(index.getObjectInfo(id))
  }
  return objects
}

function timestamp(value) {
  const match = value.match(/^(\d{1,2})\/(\d{1,2}) (\d{2}):(\d{2}):(\d{2})$/)
  assert.ok(match, value)
  const [, month, day, hour, minute, second] = match.map(Number)
  return Date.UTC(2026, month - 1, day, hour, minute, second) - 8 * 60 * 60 * 1000
}

for (const key of Object.keys(campusNames)) {
  test(campusNames[key] + ' · 空间对象的跨校区标识、父子与业务位置关系', () => {
    const campus = getCampus(key)
    const index = spatialIndex(campus)
    const ids = new Set(), objects = []
    for (const site of campus.sites) {
      const building = campus.buildings.find(b => b.id === site.id)
      const entry = index.getObjectInfo(index.idOf(site.id))
      assert.ok(entry)
      assert.equal(entry.type, building ? 'building' : 'poi')
      assert.equal(entry.site.id, site.id)
      ids.add(entry.id); objects.push(entry)
      if (!building) continue

      const hotspot = index.getObjectInfo(index.idOf('people:' + site.id))
      assert.equal(hotspot.type, 'hotspot')
      assert.equal(hotspot.id, index.idOf('people:' + site.id))
      for (const floor of building.levels) {
        const floorObject = index.getObjectInfo(entry.id + ':' + floor.floor)
        assert.equal(floorObject.type, 'floor')
        assert.equal(floorObject.parent, entry.id)
        assert.equal(floorObject.level, floor)
        assert.ok(floorObject.room)
        assert.equal(floorObject.position.y, (floor.floor - 1) * 14)
        assert.ok(!ids.has(floorObject.id), 'floor IDs are unique in a campus')
        ids.add(floorObject.id)
        objects.push(floorObject)

        for (const device of floor.devices) {
          const object = index.getObjectInfo(device.id)
          assert.equal(object.type, 'device')
          assert.equal(object.parent, floorObject.id)
          assert.equal(object.device, device)
          assert.equal(object.status, device.state)
          assert.deepEqual(object.position, {
            x: building.x + device.x,
            y: floorObject.position.y,
            z: building.center + device.z,
          })
          assert.ok(!ids.has(object.id), 'device IDs are unique in a campus')
          ids.add(object.id); objects.push(object)
        }
      }
    }
    for (const row of [...index.facilities, ...index.roads]) {
      assert.ok(row.id.startsWith(key + ':'))
      assert.ok(!ids.has(row.id), 'all object IDs are unique')
      ids.add(row.id); objects.push(row)
      if (row.type === 'facility') {
        assert.ok(campus.sites.some(site => site.id === row.site.id))
        const tours = campus.tours ?? itineraries
        assert.ok(tours[row.profile.tour].stops.includes(row.site.id))
      }
      if (row.type === 'road') {
        assert.ok(campus.edges.some(([a, b]) => a === row.ends[0] && b === row.ends[1]))
        assert.ok(row.meters > 0)
      }
    }
    assert.ok(objects.length > campus.sites.length)
  })
}

test('校区前缀隔离对象 ID，且非法 ID 不改变当前选中对象', () => {
  const north = spatialIndex(getCampus('nanshan'))
  const west = spatialIndex(getCampus('hexi'))
  assert.notEqual(north.idOf('library'), west.idOf('library'))
  assert.notEqual(north.getObjectInfo(north.idOf('library')).id, west.getObjectInfo(west.idOf('library')).id)

  const campus = getCampus('nanshan')
  const explorer = createExplorer(campus)
  const building = explorer.idOf('library')
  const floor = building + ':2'
  const device = campus.buildings.find(b => b.id === 'library').levels[1].devices[0]
  assert.equal(explorer.selectObject(building), true)
  assert.equal(explorer.linkedId.value, building)
  assert.equal(explorer.selectObject(floor), true)
  assert.equal(explorer.selected.value.parent, building)
  assert.equal(explorer.linkedId.value, floor)
  assert.equal(explorer.selectObject(device.id), true)
  assert.equal(explorer.selected.value.parent, floor)
  assert.equal(explorer.linkedId.value, floor)
  assert.equal(explorer.selectObject('nanshan:missing'), false)
  assert.equal(explorer.focusObject('nanshan:missing'), false)
  assert.equal(explorer.selected.value.device, device)
  assert.equal(explorer.getObjectInfo('nanshan:missing'), null)

  explorer.highlightObject(building)
  assert.equal(explorer.highlighted.value.id, building)
  assert.equal(explorer.selected.value.device, device)
  explorer.back()
  assert.equal(explorer.selected.value.id, floor)
  assert.equal(explorer.linkedId.value, floor)
  explorer.back()
  assert.equal(explorer.selected.value.id, building)
  explorer.back()
  assert.equal(explorer.selected.value, null)
  assert.equal(explorer.highlighted.value, null)
})

test('空间探索命令调用相应聚焦回调并清除选择', () => {
  const campus = getCampus('nanshan'), focused = [], cleared = []
  const explorer = createExplorer(campus, { focus: object => focused.push(object.id), clear: () => cleared.push(true) })
  const id = explorer.idOf('library') + ':3'
  assert.equal(explorer.focusObject(id), true)
  assert.deepEqual(focused, [id])
  assert.equal(explorer.selected.value, null)
  assert.equal(explorer.selectObject(id), true)
  assert.equal(focused.at(-1), id)
  explorer.clearSelection()
  assert.equal(explorer.selected.value, null)
  assert.equal(explorer.highlighted.value, null)
  assert.deepEqual(cleared, [true])
})

test('非法楼层资料或无效关联站点会被拒绝', () => {
  const campus = getCampus('nanshan')
  const wrongFloorCount = getCampus('nanshan')
  wrongFloorCount.buildings.find(b => b.id === 'library').floors = 6
  assert.throws(() => spatialIndex(wrongFloorCount), /楼层资料缺失/)

  const missingDock = getCampus('nanshan')
  delete missingDock.places.gate
  assert.throws(() => spatialIndex(missingDock), /x/)
  assert.ok(campus)
})

test('全校区所有设备的历史时间间隔、读数、状态和图表刻度一致', () => {
  for (const key of Object.keys(campusNames)) {
    for (const building of getCampus(key).buildings) {
      for (const device of building.devices) {
        for (const window of windows) {
          const rows = samples(device, tick, epoch, window)
          assert.equal(rows.length, window.count)
          for (let i = 1; i < rows.length; i++) {
            assert.equal(timestamp(rows[i].time) - timestamp(rows[i - 1].time), window.step * sampleInterval)
          }

          if (device.state === '离线') {
            assert.deepEqual(rows, samples(device, tick + 1000, epoch, window))
            const archived = { ...device, state: '在线' }
            assert.equal(rows.at(-1).value.toFixed(1) + ' ' + device.unit, reading(archived, -60))
          } else {
            assert.equal(rows.at(-1).value.toFixed(1) + ' ' + device.unit, reading(device, tick))
            assert.equal(rows.at(-1).value > device.limit, device.state === '预警')
          }

          const chart = trendOption(device, rows, '#52e7c0', true)
          assert.equal(chart.series[0].data.length, window.count)
          assert.deepEqual(chart.series[0].data, rows.map(row => row.value))
          assert.ok(chart.yAxis.max > chart.yAxis.min)
          assert.ok(chart.tooltip.formatter([{ dataIndex: 0, value: rows[0].value }]).includes(device.unit))
        }
      }
    }
  }
})
