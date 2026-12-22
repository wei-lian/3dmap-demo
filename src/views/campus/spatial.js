import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import { floorHeight, summarize } from './campus-data.js'
import profiles from './places.json' with { type: 'json' }

// position 为校区局部坐标。建筑中心、路网入口和设备局部坐标分别保留，渲染端负责投影。
export function spatialIndex(campus) {
  const objects = new Map()
  const idOf = key => campus.key + ':' + key
  function add(object) {
    if (objects.has(object.id) || (object.parent && !objects.has(object.parent))) {
      throw Error('空间对象关联无效 ' + object.id)
    }
    objects.set(object.id, object)
    return object
  }
  const facilities = [], roads = []
  for (const site of campus.sites) {
    const b = campus.buildings.find(b => b.id === site.id)
    const profile = site.profile ?? (campus.details?.[site.id]
      ? { ...profiles[site.id], tip: site.story, hours: '以校方公告为准' }
      : profiles[site.id])
    const entry = add({
      id: idOf(site.id), type: b ? 'building' : 'poi', name: site.name, site, profile, building: b,
      status: b && summarize(b.levels).status,
      position: { x: b?.x ?? site.x, y: 0, z: b?.center ?? site.z }
    })
    if (!b) continue
    if (b.floors !== profile.rooms.length) throw Error('楼层资料缺失 ' + b.name)
    add({ ...entry, type: 'hotspot', id: idOf('people:' + site.id) })
    for (const level of b.levels) {
      const y = (level.floor - 1) * floorHeight
      const floor = add({
        ...entry, id: entry.id + ':' + level.floor, type: 'floor', parent: entry.id, level,
        name: b.name + ' · ' + level.floor + 'F', room: profile.rooms[level.floor - 1],
        position: { ...entry.position, y }, status: summarize([level]).status
      })
      for (const device of level.devices) {
        add({
          ...floor, id: device.id, type: 'device', name: device.name, parent: floor.id, device,
          position: { x: b.x + device.x, y, z: b.center + device.z }, status: device.state
        })
      }
    }
  }
  for (const [node, [x, z]] of Object.entries(campus.nodes)) {
    if (campus.places[node]) continue
    const roadsHere = campus.roadInfo && [...new Set(campus.edges.flatMap((pair,i) =>
      pair.includes(node) && campus.roadInfo[i] ? [campus.roadInfo[i].name] : []))]
    const name = roadsHere?.length ? roadsHere.join('与') + '路口' : '步行路口 ' + node.toUpperCase()
    const site = { id: 'junction:' + node, name, x, z, story: '此处连接校园步行道路，可沿道路前往相邻教学、生活与景观区域。' }
    add({ id: idOf('junction:' + node), type: 'junction', name: site.name, site,
      profile: { hours: '全天通行 · 示意', stay: '路口导向点', tip: site.story },
      position: { x, y: 0, z } })
  }
  for (const [key, entry] of Object.entries(profiles)) {
    if (!entry.at) continue
    const profile = campus.services?.[key] ? { ...entry, ...campus.services[key], hours:'以现场公告为准' } : entry
    const site = campus.places[profile.at]
    facilities.push(add({
      id: idOf(key), name: profile.name, type: 'facility', profile, site, key,
      position: { x: site.x, y: 0, z: site.z }
    }))
  }
  campus.streets.forEach(([[x, z], [u, v]], index) => {
    const ends = campus.edges[index]
    const meters = Math.round(Math.hypot(u - x, v - z) * campus.scale)
    const label = id => campus.places[id]?.name || (campus.roadInfo && objects.get(idOf('junction:'+id))?.name) || '路口 ' + id.toUpperCase()
    roads.push(add({
      id: idOf('road:' + ends.join('-')), type: 'road', index, ends, meters,
      name: campus.roadInfo?.[index]?.name ?? '校园路段 ' + String(index + 1).padStart(2, '0'),
      segment: ends.map(label).join(' — '), position: { x: (x + u) / 2, y: 0, z: (z + v) / 2 }
    }))
  })
  return { idOf, facilities, roads, getObjectInfo: id => objects.get(id) ?? null }
}

// 选中与单纯重新定位分离，同一套命令同时供模型拾取、搜索、历史链接和键盘使用。
export function createExplorer(campus, { focus, clear } = {}) {
  const index = spatialIndex(campus)
  const selected = shallowRef(null), highlighted = shallowRef(null)
  function highlightObject(id) {
    highlighted.value = index.getObjectInfo(id)
  }
  function focusObject(id) {
    const object = index.getObjectInfo(id)
    if (!object) return false
    focus?.(object)
    return true
  }
  function selectObject(id) {
    const object = index.getObjectInfo(id)
    if (!object) return false
    highlighted.value = null
    selected.value = object
    return focusObject(id)
  }
  function clearSelection() {
    highlighted.value = selected.value = null
    clear?.()
  }
  function back() {
    if (selected.value?.parent) selectObject(selected.value.parent)
    else clearSelection()
  }
  const linkedId = computed(() => {
    const obj = selected.value
    if (obj?.type === 'hotspot') return index.idOf(obj.site.id)
    if (obj?.type === 'device') return obj.parent
    if (obj?.type === 'building' || obj?.type === 'floor') return obj.id
    return undefined
  })
  return { ...index, selected, highlighted, linkedId, selectObject, focusObject, highlightObject, clearSelection, back }
}

// 两张地图的模拟读数使用同一时基，切页后不会从第一帧重新计数。
const epoch = Date.now()
export function useCampusClock() {
  const now = () => Math.floor((Date.now() - epoch) / 5000)
  const tick = ref(now())
  const timer = setInterval(() => { tick.value = now() }, 1000)
  onBeforeUnmount(() => clearInterval(timer))
  return tick
}
