import test from 'node:test'
import assert from 'node:assert/strict'
import { getCampus, campusNames, itineraries, modes } from '../src/views/campus/campus-data.js'
import { useItinerary } from '../src/views/campus/use-itinerary.js'

// 每次重规划都模拟页面暂停动画、清空里程的过程，防止旧行程坐标被重置后才读取。
function setup(key = 'nanshan') {
  const playback = { running: false, changes: 0 }
  const trip = useItinerary(getCampus(key), {
    beforeChange() {
      const previous = playback.running
      playback.running = false
      trip.distance.value = 0
      return previous
    },
    afterChange(resume) {
      playback.running = resume
      playback.changes++
    }
  })
  return { trip, playback }
}

function position(trip) {
  const { x, z } = trip.world.value
  return [x, z]
}

test('行走越过教学楼时保留该帧的剩余步长，并立即沿下一段前进', () => {
  const { trip } = setup()
  const { visits } = trip.line.value
  for (const stop of visits.slice(1,-1)) {
    trip.distance.value = stop.distance - 1
    trip.advance(4)
    assert.equal(trip.distance.value, stop.distance + 3)
    assert.equal(trip.visited.value.at(-1).site, stop.site)
    assert.equal(trip.done.value, false)
    const after = position(trip)
    trip.advance(4)
    assert.notDeepEqual(position(trip), after)
  }
})

test('自定义行走和自动导览可连续经过多个地点，只在终点停止', () => {
  for (const mode of ['custom','tour']) {
    const { trip } = setup()
    if (mode === 'tour') trip.startTour('visit')
    else {
      trip.change('gate','west','custom')
      trip.addVia('class')
    }
    const { visits, distance } = trip.line.value
    assert.ok(visits.length >= 3)
    trip.advance(visits.at(-2).distance)
    assert.deepEqual(trip.visited.value, visits.slice(0,-1))
    assert.deepEqual(trip.via.value, [])
    trip.advance(1)
    assert.equal(trip.distance.value, visits.at(-2).distance + 1)
    trip.advance(distance)
    assert.equal(trip.distance.value, distance)
    assert.equal(trip.world.value.site, trip.lastStop.value)
    assert.ok(trip.done.value)
  }
})

// 沿途可能多次经过同一地点。依照播放器的到站顺序推进，检查所有指定地点都确实到达。
function walk(trip, expected) {
  const pending = expected.slice()
  for (const visit of trip.line.value.visits) {
    trip.distance.value = visit.distance
    const site = trip.world.value.site
    assert.equal(site, visit.site)
    if (site === pending[0]) pending.shift()
  }
  assert.deepEqual(pending, [])
  assert.ok(trip.done.value)
  assert.equal(trip.world.value.site, expected.at(-1))
  assert.deepEqual(trip.via.value, [])
}

test('手动起点和交换支持普通单程及逆序多站路线', () => {
  const { trip } = setup()
  trip.change('lake', 'food')
  assert.equal(trip.world.value.site, 'lake')
  assert.equal(trip.lastStop.value, 'food')
  trip.addVia('dorm')
  trip.addVia('class')
  trip.reverse()
  walk(trip, ['food', 'class', 'dorm', 'lake'])
})

test('提前路过尚未轮到的地点时，编辑路线仍按指定顺序回访', () => {
  const { trip } = setup()
  trip.change('gate', 'food')
  trip.addVia('west')
  trip.addVia('hall')
  trip.distance.value = trip.line.value.visits.find(p => p.site === 'hall').distance
  assert.deepEqual(trip.via.value, ['west', 'hall'])
  trip.addVia('field')
  walk(trip, ['hall', 'west', 'hall', 'field', 'food'])
})

test('已在地点停留时连续加站，消除旧路段的虚拟起点并保留已选途经点', () => {
  const { trip, playback } = setup()
  trip.distance.value = 10
  trip.addVia('west')
  trip.distance.value = trip.line.value.visits.find(p => p.site === 'hall').distance
  trip.addVia('food')
  assert.equal(trip.first.value, 'hall')
  assert.equal(trip.origin.value, null)
  assert.equal(playback.running, false)
  trip.goTo('lab')
  assert.equal(playback.running, true)
  walk(trip, ['hall', 'west', 'food', 'lab'])
})

test('无效或重复输入不打断播放，不允许移除环线唯一的途经点', () => {
  const { trip, playback } = setup()
  trip.goTo('food')
  trip.distance.value = trip.line.value.distance
  trip.addVia('gate')
  const before = playback.changes
  assert.equal(trip.addVia('gate'), false)
  assert.equal(trip.removeVia(0), false)
  assert.equal(trip.clearVia(), false)
  assert.equal(trip.removeVia(-1), false)
  assert.equal(trip.change('gate', 'gate'), false)
  assert.equal(trip.changeEnd('food'), false)
  assert.equal(trip.goTo('constructor'), false)
  assert.equal(trip.startTour('unknown'), false)
  assert.equal(trip.startTour('visit', 'unknown'), false)
  assert.equal(trip.selectMode('unknown'), false)
  assert.equal(playback.changes, before)
  walk(trip, ['food', 'gate', 'food'])
})

test('自定义起终点和地图直达均保留手动站点，去除预设推荐站', () => {
  const { trip, playback } = setup()
  trip.addVia('dorm')
  trip.addVia('food')
  trip.selectMode('custom')
  assert.equal(trip.kind.value, 'custom')
  assert.deepEqual(trip.stops.value, ['gate', 'dorm', 'food', 'library'])
  trip.change('lake', 'library')
  assert.equal(trip.kind.value, 'custom')
  assert.deepEqual(trip.stops.value, ['lake', 'dorm', 'food', 'library'])
  trip.selectMode('visit')
  trip.changeEnd('lab')
  assert.deepEqual(trip.stops.value, ['lake', 'dorm', 'food', 'lab'])
  assert.equal(playback.running, false)
  trip.selectMode('scenic')
  trip.goTo('lab')
  assert.deepEqual(trip.stops.value, ['lake', 'dorm', 'food', 'lab'])
  assert.equal(playback.running, true)
  walk(trip, ['lake', 'dorm', 'food', 'lab'])
  trip.selectMode('custom')
  assert.equal(trip.first.value, 'lab')
  trip.goTo('class')
  walk(trip, ['lab', 'class'])
})

test('途中切换自定义并清空经停点后，从原路段直达新终点', () => {
  const { trip, playback } = setup()
  trip.addVia('west')
  trip.addVia('dorm')
  playback.running = true
  trip.distance.value = trip.line.value.points[1].distance / 3
  const here = position(trip)
  trip.selectMode('custom')
  assert.deepEqual(position(trip), here)
  assert.equal(trip.first.value, 'here')
  assert.deepEqual(trip.via.value, ['west', 'dorm'])
  trip.changeEnd('field')
  assert.deepEqual(trip.stops.value, ['west', 'dorm', 'field'])
  assert.equal(trip.clearVia(), true)
  assert.deepEqual(position(trip), here)
  assert.equal(playback.running, true)
  assert.deepEqual(trip.stops.value, ['field'])
  assert.equal(trip.clearVia(), false)
  walk(trip, ['field'])
})

for (const key of Object.keys(campusNames)) {
  test(campusNames[key] + ' · 行走途中连续增删、切换路线、修改终点均原地接续', () => {
    const { trip, playback } = setup(key)
    playback.running = true
    trip.distance.value = trip.line.value.points[1].distance / 2
    const here = position(trip)
    trip.addVia('dorm')
    trip.addVia('lab')
    trip.addVia('food')
    assert.deepEqual(trip.via.value, ['hall', 'class', 'dorm', 'lab', 'food'])
    assert.equal(trip.first.value, 'here')
    assert.equal(trip.reverse(), false)
    assert.equal(trip.available.value.some(p => p.id === 'lab'), false)
    trip.removeVia(3)
    trip.selectMode('normal')
    trip.changeEnd('field')
    assert.deepEqual(position(trip), here)
    assert.equal(playback.running, true)
    trip.distance.value = 2
    const moved = position(trip)
    trip.addVia('hill')
    assert.notDeepEqual(moved, here)
    assert.deepEqual(position(trip), moved)
    walk(trip, ['dorm', 'food', 'hill', 'field'])
  })

  test(campusNames[key] + ' · 到站选择新路线、添加途经点及推荐导览均从上次终点接续', () => {
    const { trip, playback } = setup(key)
    walk(trip, ['gate', 'hall', 'class', 'library'])
    for (const type of Object.keys(modes)) {
      const here = trip.world.value.site
      const oldStart = trip.first.value
      trip.selectMode(type)
      assert.equal(trip.world.value.site, here)
      assert.notEqual(trip.lastStop.value, oldStart)
      walk(trip, [here, ...trip.via.value, trip.lastStop.value])
    }
    trip.goTo('food')
    walk(trip, ['food'])
    trip.addVia('hill')
    assert.equal(trip.world.value.site, 'food')
    trip.changeEnd('class')
    walk(trip, ['food', 'hill', 'class'])
    for (const [tour, preset] of Object.entries(itineraries)) {
      if (trip.world.value.site !== 'class') {
        trip.goTo('class')
        walk(trip, ['class'])
      }
      playback.running = false
      trip.startTour(tour, 'west')
      assert.equal(playback.running, true)
      assert.equal(trip.first.value, 'class')
      walk(trip, ['class', 'west', ...preset.stops.slice(1).filter(id => id !== 'class')])
    }
  })
}
