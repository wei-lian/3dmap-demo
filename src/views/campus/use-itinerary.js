import { computed, ref, shallowRef } from 'vue'
import { itineraries, modes } from './campus-data.js'
import { continueRoute, locate, nextDestination, plan } from './paths.js'

const suggestions = { normal: [], scenic: ['hill', 'lake'], visit: ['hall', 'class'] }

// 起点是路段中点时，origin 单独保存该坐标和路段，stops 仅包含真实地点。
export function useItinerary(campus, { beforeChange, afterChange } = {}) {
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

  // 显式选择起点允许移到指定位置。切换路线风格只替换推荐站，不清除手动添加的途经点。
  function change(a, b, type = 'normal') {
    if (!valid(a) || !valid(b) || a === b || !Object.hasOwn(modes, type)) return false
    const keep = manual.value.filter(id => id !== a && id !== b)
    const recommended = suggestions[type].filter(id => id !== a && !keep.includes(id))
    return apply({ site: a }, [...recommended, ...keep], b, type, keep)
  }

  // 多站点行程用于编辑起点、终点和途经点。途中出发时沿用路边精确坐标。
  function setStops(ids, from = null, type = 'custom', manualStops = []) {
    if (!Array.isArray(ids) || ids.length < 2 || !ids.every(valid) || !Object.hasOwn(modes, type) && type !== 'custom' && type !== 'tour') return false
    const start = from || { site: ids[0] }
    const ordered = start.site && ids[0] === start.site ? ids.slice(1) : ids.slice()
    if (!ordered.length || ordered.at(-1) === start.site && ordered.length === 1) return false
    return apply(start, ordered.slice(0, -1), ordered.at(-1), type, manualStops)
  }

  function selectMode(type) {
    if (!Object.hasOwn(modes, type)) return false
    const here = world.value
    const keep = manual.value
    const recommended = suggestions[type].filter(id => id !== here.site && !keep.includes(id))
    const end = done.value || here.site === lastStop.value
      ? nextDestination(campus.sites, recommended, here.site, first.value)
      : lastStop.value
    return apply(here, [...recommended, ...keep], end, type, keep)
  }

  // 更换终点沿用未完成的行程。点击“走到这里”立即出发，仍保留用户指定的经停点。
  function changeEnd(id) {
    if (!valid(id) || id === world.value.site) return false
    return apply(world.value, via.value, id, kind.value, manual.value)
  }

  function goTo(id) {
    if (!valid(id) || id === world.value.site) return false
    const remaining = id === lastStop.value ? via.value : manual.value
    return apply(world.value, remaining, id, 'custom', manual.value, true)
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

  function reverse() {
    if (origin.value) return false
    const pending = stops.value.slice(1, -1).reverse()
    return apply({ site: lastStop.value }, pending, first.value, 'custom', pending)
  }

  // 预设行程保留参观点及最终站。人物已离开入口时，从现场接入路线，省去起点跳转。
  function startTour(key, viaId) {
    if (!Object.hasOwn(itineraries, key) || (viaId != null && !valid(viaId))) return false
    const here = world.value
    const preset = itineraries[key].stops
    const pending = preset.slice(1, -1).filter(id => id !== here.site)
    if (viaId && viaId !== here.site && !pending.includes(viaId)) pending.unshift(viaId)
    return apply(here, pending, preset.at(-1), 'tour', [], true)
  }

  return {
    stops, origin, kind, distance, line, world, visited, done, first, lastStop, via, available,
    change, setStops, changeEnd, selectMode, addVia, removeVia, reverse, startTour, goTo
  }
}
