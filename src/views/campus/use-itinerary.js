import { computed, ref, shallowRef } from 'vue'
import { itineraries } from './campus-data.js'
import { continueRoute, locate, nextDestination, plan } from './paths.js'

const suggestions = { custom: [], normal: [], scenic: ['hill', 'lake'], visit: ['hall', 'class'] }

// 起点是路段中点时，origin 单独保存该坐标和路段，stops 仅包含真实地点。
export function useItinerary(campus, { beforeChange, afterChange } = {}) {
  const tours = campus.tours ?? itineraries
  const initial = ['gate', ...suggestions.visit, 'library']
  const route = shallowRef({
    stops: initial, kind: 'visit', manual: [], line: plan(campus, initial)
  })
  const distance = ref(0)
  const line = computed(() => route.value.line)
  const stops = computed(() => route.value.stops)
  const kind = computed(() => route.value.kind)
  const origin = computed(() => line.value.origin)
  const first = computed(() => origin.value ? 'here' : stops.value[0])
  const lastStop = computed(() => stops.value.at(-1))
  const world = computed(() => locate(line.value, distance.value))
  const visited = computed(() => line.value.visits.filter(p => p.distance <= distance.value))
  const done = computed(() => distance.value >= line.value.distance)
  const valid = id => typeof id === 'string' && Object.hasOwn(campus.places, id)

  // 途经点只更新已访问列表和介绍。一帧跨过站点时，剩余步长继续计入下一段。
  function advance(step) {
    if (step > 0) distance.value = Math.min(line.value.distance, distance.value + step)
  }

  // 路过地点可以触发介绍，但打卡顺序由途经点决定。
  const via = computed(() => {
    const rest = continueRoute(stops.value, world.value, visited.value.map(p => p.site), origin.value)
    return rest.stops.slice(rest.origin ? 0 : 1, -1)
  })
  const manual = computed(() => via.value.filter(id => route.value.manual.includes(id)))
  const available = computed(() => campus.sites.filter(({ id }) =>
    id !== world.value.site && id !== lastStop.value && !via.value.includes(id)))

  // 先计算完整的下一段行程，再暂停旧动画。回调可能重置 distance，不能在回调后读取旧坐标。
  function apply(start, pending, end, mode, userStops = [], autoplay = false) {
    const middle = [...new Set(pending)].filter(id => id !== end)
    if (middle[0] === start.site) middle.shift()
    if (start.site === end && !middle.length) return false
    const ids = start.site ? [start.site, ...middle, end] : [...middle, end]
    if (!ids.every(valid)) return false
    const next = plan(campus, ids, start.site ? null : start)
    const resume = beforeChange?.() ?? false
    distance.value = 0
    route.value = { stops: ids, line: next, kind: mode, manual: userStops }
    afterChange?.(autoplay || resume)
    return true
  }

  // 手动经停点保留原顺序。切换路线仅替换推荐站，已走完的路线从当前位置续接。
  function replan(start, end, type) {
    if (!Object.hasOwn(suggestions, type)) return false
    const keep = manual.value.filter(id => id !== end)
    const recommended = suggestions[type].filter(id => id !== start.site && !keep.includes(id))
    if (start.site === end && !keep.length) {
      end = nextDestination(campus.sites, recommended, start.site, first.value)
    }
    return apply(start, [...recommended, ...keep], end, type, keep)
  }

  // 只有显式编辑起点才允许把人物移动到其他位置。
  function change(a, b, type = kind.value === 'custom' ? 'custom' : 'normal') {
    if (!valid(a) || !valid(b) || a === b) return false
    return replan({ site: a }, b, type)
  }

  function selectMode(type) {
    return replan(world.value, lastStop.value, type)
  }

  // 手动选择终点只沿用尚未抵达的自选站，点击“走到这里”则同步开始播放。
  function changeEnd(id, autoplay = false) {
    if (!valid(id) || id === world.value.site) return false
    return apply(world.value, manual.value, id, 'custom', manual.value, autoplay)
  }

  function goTo(id) {
    return changeEnd(id, true)
  }

  function addVia(id) {
    if (!available.value.some(p => p.id === id)) return false
    return apply(world.value, [...via.value, id], lastStop.value, kind.value, [...manual.value, id])
  }

  function removeVia(index) {
    if (!Number.isInteger(index) || index < 0 || index >= via.value.length) return false
    const pending = via.value.filter((_, i) => i !== index)
    return apply(world.value, pending, lastStop.value, kind.value, manual.value.filter(id => pending.includes(id)))
  }

  // 一次性清除剩余经停点，保持当前位置、目的地和原来的播放状态。
  function clearVia() {
    if (!via.value.length) return false
    return apply(world.value, [], lastStop.value, 'custom')
  }

  function reverse() {
    if (origin.value) return false
    const pending = stops.value.slice(1, -1).reverse()
    return apply({ site: lastStop.value }, pending, first.value, 'custom', pending)
  }

  // 预设行程保留参观点及最终站。人物已离开入口时，从现场接入路线，省去起点跳转。
  function startTour(key, viaId) {
    if (!Object.hasOwn(tours, key) || (viaId != null && !valid(viaId))) return false
    const here = world.value
    const preset = tours[key].stops
    const pending = preset.slice(1, -1).filter(id => id !== here.site)
    if (viaId && viaId !== here.site && !pending.includes(viaId)) pending.unshift(viaId)
    return apply(here, pending, preset.at(-1), 'tour', [], true)
  }

  return {
    stops, origin, kind, distance, line, world, visited, done, first, lastStop, via, available,
    advance, change, changeEnd, selectMode, addVia, removeVia, clearVia, reverse, startTour, goTo
  }
}
