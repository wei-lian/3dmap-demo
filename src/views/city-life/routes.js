// Routes use the caller's scene coordinates. Widths and speeds are in metres.
export function prepareLifeRoute(route, unitsPerMetre = 1) {
  if (!Number.isFinite(unitsPerMetre) || unitsPerMetre <= 0) return null
  const points = [], lengths = [0]
  for (const p of route?.points || []) {
    if (!Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue
    const previous = points.at(-1)
    const distance = previous ? Math.hypot(p[0] - previous[0], p[1] - previous[1]) / unitsPerMetre : 0
    if (previous && distance < .01) continue
    points.push([p[0], p[1]])
    if (previous) lengths.push(lengths.at(-1) + distance)
  }
  const length = lengths.at(-1)
  if (points.length < 2 || length < 12) return null
  const halfWidth = Number.isFinite(route.halfWidth) ? Math.max(1.5, route.halfWidth) : 5
  const sidewalk = Number.isFinite(route.sidewalk) ? Math.max(0, route.sidewalk) : 2
  const closed = route.closed === true && Math.hypot(points[0][0] - points.at(-1)[0], points[0][1] - points.at(-1)[1]) < unitsPerMetre
  return { points, lengths, length, halfWidth, sidewalk, closed, unitsPerMetre }
}

export function sampleLifeRoute(route, distance, offset = 0, direction = 1) {
  const { points, lengths, length, unitsPerMetre } = route
  const at = Math.max(0, Math.min(length, distance))
  let lo = 1, hi = lengths.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (lengths[mid] < at) lo = mid + 1
    else hi = mid
  }
  const i = lo, [ax, az] = points[i - 1], [bx, bz] = points[i]
  const span = lengths[i] - lengths[i - 1], t = span ? (at - lengths[i - 1]) / span : 0
  const dx = (bx - ax) / (span * unitsPerMetre), dz = (bz - az) / (span * unitsPerMetre)
  const sign = direction < 0 ? -1 : 1, tx = dx * sign || 0, tz = dz * sign || 0
  return { x: ax + (bx - ax) * t - tz * offset * unitsPerMetre,
    z: az + (bz - az) * t + tx * offset * unitsPerMetre, tx, tz }
}

// Open routes run in both directions. Closed routes keep travelling around the loop.
export function routeProgress(route, initial, elapsed, speed) {
  if (route.closed) return { distance: ((initial + elapsed * speed) % route.length + route.length) % route.length, direction: 1 }
  const margin = Math.min(4, route.length * .12), span = route.length - 2 * margin
  const phase = ((initial + elapsed * speed) % (span * 2) + span * 2) % (span * 2)
  return phase < span ? { distance: margin + phase, direction: 1 }
    : { distance: margin + span * 2 - phase, direction: -1 }
}
