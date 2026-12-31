import { Vector3 } from 'three'
import { project } from './places.js'
import { osmRoads } from './osm-roads.js'
import { peripheralRoads } from './peripheral-roads.js'

const ROAD_RANK = {
  motorway: 1, trunk: 1, primary: 2, secondary: 3, tertiary: 4,
  residential: 5, unclassified: 5, living_street: 5, pedestrian: 5
}
// Tile classes are motorway, trunk, primary, secondary, tertiary, minor, path, service.
const SURFACE_RANK = [1, 1, 2, 3, 4, 5, 5, 5]
const numberedRoute = name => /^(?:[GSXY]\s*\d|\d+\s*[乡县省国]道)/i.test(name)
const highwayName = name => /高速|绕城|国道|省道/.test(name) || numberedRoute(name)

// 从道路中心线按实际长度取点，长道路的标签也能在缩放后进入画面。
export function buildRoadLabelPoints(roads) {
  const points = []
  for (const road of roads) {
    const name = road.name?.trim()
    const rank = ROAD_RANK[road.highway]
    if (!name || /隧道/.test(name) || !rank || !Array.isArray(road.points)) continue
    const path = road.points.filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
      .map(([lon, lat]) => project({ lon, lat }).map(v => v * 100))
    const lengths = [0]
    for (let i = 1; i < path.length; i++) {
      lengths.push(lengths[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]))
    }
    const total = lengths.at(-1)
    if (!total) continue
    const count = Math.max(1, Math.min(12, Math.ceil(total / 150)))
    for (let j = 0; j < count; j++) {
      const at = total * (j + .5) / count
      let i = 1
      while (i < lengths.length - 1 && lengths[i] < at) i++
      const segment = lengths[i] - lengths[i - 1]
      if (!segment) continue
      const t = (at - lengths[i - 1]) / segment
      points.push({ name, rank, x: path[i - 1][0] + (path[i][0] - path[i - 1][0]) * t,
        z: path[i - 1][1] + (path[i][1] - path[i - 1][1]) * t })
    }
  }
  return points
}

// The compiled city names have already been clipped to surface roads.
export function surfaceRoadLabelPoints(names) {
  const points = []
  for (const [name, kind, flat] of names || []) {
    if (!name || kind < 0 || kind > 7 || /隧道|铁路/.test(name) || !Array.isArray(flat)) continue
    const path = []
    for (let i = 0; i + 1 < flat.length; i += 2) path.push([flat[i] * .1, flat[i + 1] * .1])
    const lengths = [0]
    for (let i = 1; i < path.length; i++) lengths.push(lengths[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]))
    const total = lengths.at(-1)
    if (!total) continue
    const count = Math.max(1, Math.min(12, Math.ceil(total / 150)))
    for (let j = 0, i = 1; j < count; j++) {
      const at = total * (j + .5) / count
      while (i < lengths.length - 1 && lengths[i] < at) i++
      const segment = lengths[i] - lengths[i - 1]
      if (!segment) continue
      const t = (at - lengths[i - 1]) / segment
      points.push({ name, rank: SURFACE_RANK[kind], x: path[i - 1][0] + (path[i][0] - path[i - 1][0]) * t,
        z: path[i - 1][1] + (path[i][1] - path[i - 1][1]) * t })
    }
  }
  return points
}

const overlaps = (a, b) => a[0] < b[2] + 4 && a[2] + 4 > b[0] && a[1] < b[3] + 3 && a[3] + 3 > b[1]

// projectPoint 返回屏幕像素坐标或 null。此函数与 DOM 无关，便于测试避让。
export function layoutRoadLabels(points, projectPoint, {
  width, height, distance, inset = 0, bottom = 80, occupied = [], limit = 32, centerX = 0, centerZ = 0
}) {
  if (width <= inset || height <= bottom) return []
  const maxRank = distance > 5500 ? 4 : distance > 2200 ? 2 : distance > 800 ? 3 : distance > 300 ? 4 : 5
  const candidates = []
  for (const point of points) {
    if (point.rank > maxRank) continue
    if (distance > 5500 && point.rank > 2 && !/路|街|大道|道|巷/.test(point.name)) continue
    const dist = Math.hypot(point.x - centerX, point.z - centerZ)
    // 相机视距以场景单位计，过滤远离观察区的道路。
    if (dist > Math.max(100, distance * 2.4)) continue
    const screen = projectPoint(point)
    if (!screen) continue
    const [x, y] = screen
    const w = point.name.length * 13 + 12, h = 20
    const box = [x - w / 2, y - h / 2, x + w / 2, y + h / 2]
    if (box[0] < inset + 8 || box[2] > width - 8 || box[1] < 62 || box[3] > height - bottom) continue
    candidates.push({ ...point, screen: [x, y], box, dist })
  }
  // At city scale, keep recognizable streets ahead of route numbers and
  // expressways. At street scale, preserve the road hierarchy.
  const priority = p => p.rank + (distance > 2200 && highwayName(p.name) ? 4 : 0)
  candidates.sort((a, b) => priority(a) - priority(b) || a.dist - b.dist)
  const used = [...occupied], names = new Set(), labels = []
  for (const point of candidates) {
    if (labels.length >= limit) break
    if (names.has(point.name) || used.some(box => overlaps(point.box, box))) continue
    used.push(point.box)
    names.add(point.name)
    labels.push(point)
  }
  return labels
}

// 与绍兴街道标签一样投影到地图覆盖层，避免文字随地形发生深度闪烁。
export function createRoadLabels(host, heightAt) {
  let points = buildRoadLabelPoints([...osmRoads, ...peripheralRoads])
  const anchor = new Vector3()
  const elements = Array.from({ length: 32 }, () => {
    const el = document.createElement('span')
    el.className = 'nanchang-road-label'
    el.hidden = true
    el.setAttribute('aria-hidden', 'true')
    Object.assign(el.style, { position: 'absolute', left: '0', top: '0', pointerEvents: 'none',
      whiteSpace: 'nowrap', color: '#476752', font: '500 13px/20px "Microsoft YaHei", sans-serif',
      textShadow: '0 1px 1px #fff, 1px 0 1px #fff, -1px 0 1px #fff, 0 -1px 1px #fff' })
    host.append(el)
    return el
  })
  let lastUpdate = -Infinity
  function hide() { for (const el of elements) el.hidden = true }
  function update(camera, { enabled = true, distance, inset = 0, bottom = 80, occupied = [], centerX = 0, centerZ = 0 } = {}) {
    if (!enabled || !Number.isFinite(distance)) { hide(); lastUpdate = -Infinity; return }
    const now = performance.now()
    if (now - lastUpdate < 100) return
    lastUpdate = now
    const width = host.clientWidth, height = host.clientHeight
    camera.updateMatrixWorld()
    const labels = layoutRoadLabels(points, point => {
      anchor.set(point.x, heightAt(point.x, point.z), point.z).project(camera)
      if (anchor.z <= -1 || anchor.z >= 1) return null
      return [(anchor.x + 1) * width / 2, (1 - anchor.y) * height / 2]
    }, { width, height, distance, inset, bottom, occupied: [...occupied, ...overlayBounds()], centerX, centerZ,
      limit: distance > 5500 ? 20 : 32 })
    elements.forEach((el, i) => {
      const label = labels[i]
      el.hidden = !label
      if (!label) return
      if (el.textContent !== label.name) el.textContent = label.name
      el.style.transform = `translate(${Math.round(label.screen[0])}px,${Math.round(label.screen[1])}px) translate(-50%,-50%)`
    })
  }
  function overlayBounds() {
    const parent = host.getBoundingClientRect()
    return [...host.querySelectorAll('.nanchang-map-label:not([hidden]), .nanchang-site-label:not([hidden])'),
      ...host.parentElement.querySelectorAll('.nanchang-header, .nc-launch, .nc-map-tools, .nc-district-tools, .nc-camera-tools')]
      .map(el => {
        const r = el.getBoundingClientRect()
        return [r.left - parent.left, r.top - parent.top, r.right - parent.left, r.bottom - parent.top]
      })
  }
  return { update, setSurfaceNames(names) { points = surfaceRoadLabelPoints(names); lastUpdate = -Infinity },
    dispose() { elements.forEach(el => el.remove()) } }
}
