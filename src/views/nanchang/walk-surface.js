// city.json uses metres, while the scene uses ten metres per unit.
const SCALE = .1

function inside(ring, x, z) {
  let hit = false
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const ax = ring[i] * SCALE, az = ring[i + 1] * SCALE
    const bx = ring[j] * SCALE, bz = ring[j + 1] * SCALE
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) hit = !hit
  }
  return hit
}

function segmentIndex(lines, widthFor) {
  const cell = 32, cells = new Map()
  for (const [kind, path] of lines || []) {
    const width = widthFor(kind)
    if (!width) continue
    for (let i = 2; i + 1 < path.length; i += 2) {
      const ax = path[i - 2] * SCALE, az = path[i - 1] * SCALE
      const bx = path[i] * SCALE, bz = path[i + 1] * SCALE
      const segment = { ax, az, bx, bz, width }
      for (let ix = Math.floor((Math.min(ax, bx) - width) / cell); ix <= Math.floor((Math.max(ax, bx) + width) / cell); ix++) {
        for (let iz = Math.floor((Math.min(az, bz) - width) / cell); iz <= Math.floor((Math.max(az, bz) + width) / cell); iz++) {
          const key = `${ix}:${iz}`
          if (!cells.has(key)) cells.set(key, [])
          cells.get(key).push(segment)
        }
      }
    }
  }
  return (x, z) => (cells.get(`${Math.floor(x / cell)}:${Math.floor(z / cell)}`) || []).some(({ ax, az, bx, bz, width }) => {
    const dx = bx - ax, dz = bz - az, len = dx * dx + dz * dz
    const t = len ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len)) : 0
    return (x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2 <= width * width
  })
}

// Choose a point on the actual road segment nearest the current map view.
export function nearestWalkStreet(names, x, z, name = '') {
  let best = null, min = Infinity
  for (const [label, kind, path] of names || []) {
    if (!label || /隧道|铁路|高速/.test(label) || kind < 2 || kind > 7 || (name && label !== name)) continue
    for (let i = 2; i + 1 < path.length; i += 2) {
      const ax = path[i - 2] * SCALE, az = path[i - 1] * SCALE
      const dx = path[i] * SCALE - ax, dz = path[i + 1] * SCALE - az
      const len = Math.hypot(dx, dz)
      if (!len) continue
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (len * len)))
      const px = ax + dx * t, pz = az + dz * t
      const distance = Math.hypot(px - x, pz - z)
      if (distance >= min) continue
      min = distance
      const halfWidth = ([26, 22, 17, 13, 10, 7, 3, 5, 8][kind] || 7) / 20 + .2
      const tx = dx / len, tz = dz / len
      best = { name: label, x: px, z: pz, tx, tz, halfWidth }
    }
  }
  return best
}

export function createWalkSurface(city) {
  const districts = Object.values(city?.districts || {}).flat()
  const water = city?.lakes || []
  const bounds = ring => {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity
    for (let i = 0; i + 1 < ring.length; i += 2) {
      x0 = Math.min(x0, ring[i] * SCALE); x1 = Math.max(x1, ring[i] * SCALE)
      z0 = Math.min(z0, ring[i + 1] * SCALE); z1 = Math.max(z1, ring[i + 1] * SCALE)
    }
    return [x0, z0, x1, z1]
  }
  const areas = districts.map(ring => ({ ring, box: bounds(ring) }))
  const lakes = water.map(rings => ({ rings, box: bounds(rings[0] || []) }))
  const inBox = ([a, b, c, d], x, z) => x >= a && x <= c && z >= b && z <= d
  const stream = segmentIndex(city?.streams, kind => kind ? 1.2 : .35)
  let road
  return (x, z) => {
    if (areas.length && !areas.some(({ ring, box }) => inBox(box, x, z) && inside(ring, x, z))) return false
    const wet = stream(x, z) || lakes.some(({ rings, box }) => inBox(box, x, z) && inside(rings[0], x, z)
      && !rings.slice(1).some(ring => inside(ring, x, z)))
    if (!wet) return true
    // Mapped surface roads can cross water on bridges. Build the road index
    // only when the walker first approaches water.
    road ??= segmentIndex(city?.roads, kind => ([26, 22, 17, 13, 10, 7, 3, 5][kind] || 0) / 20)
    return road(x, z)
  }
}
