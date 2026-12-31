import { createCampusCityLayer } from './campus-kit.js'

// 公园边界采用米制坐标，支持成对坐标或展开的坐标数组。
function ringOf(value) {
  if (!Array.isArray(value)) return null
  const ring = Array.isArray(value[0]) ? value : Array.from({ length: Math.floor(value.length / 2) },
    (_, i) => [value[i * 2], value[i * 2 + 1]])
  if (ring.length < 3 || !ring.every(p => Number.isFinite(p[0]) && Number.isFinite(p[1]))) return null
  return ring
}

function contains(ring, x, z) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i], [c, d] = ring[j]
    if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) inside = !inside
  }
  return inside
}

function edgeDistance(ring, x, z) {
  let distance = Infinity
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[j], [c, d] = ring[i], dx = c - a, dz = d - b
    const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)))
    distance = Math.min(distance, Math.hypot(x - a - t * dx, z - b - t * dz))
  }
  return distance
}

// 沿公园边缘稀疏布置座椅与垃圾桶，避开不适合放置的地面和已有地物。
export function layoutParkFurniture(areas, { heightAt = () => 0, blocked = () => false } = {}) {
  const placements = []
  for (const [kind, raw] of areas) {
    if (!['park', 'garden', 'recreation_ground'].includes(kind)) continue
    // 城市绿地数据保存为外环及可选的内环。
    const rings = Array.isArray(raw?.[0]) && raw[0].length > 2
      ? raw.map(ringOf).filter(Boolean) : [ringOf(raw)].filter(Boolean)
    const ring = rings[0]
    if (!ring) continue
    const fits = (x, z, margin) => contains(ring, x, z) && edgeDistance(ring, x, z) >= margin &&
      !rings.slice(1).some(hole => contains(hole, x, z) || edgeDistance(hole, x, z) < margin)
    const edges = []
    let perimeter = 0
    for (let i = 0; i < ring.length; i++) {
      const [x, z] = ring[i], [u, v] = ring[(i + 1) % ring.length]
      const length = Math.hypot(u - x, v - z)
      if (length) { edges.push({ x, z, dx: (u - x) / length, dz: (v - z) / length, length, start: perimeter }); perimeter += length }
    }
    if (perimeter < 30) continue
    const step = Math.max(36, perimeter / 32)
    for (let s = step * .5, e = 0; s < perimeter; s += step) {
      while (e + 1 < edges.length && s >= edges[e + 1].start) e++
      const edge = edges[e], t = s - edge.start
      const x = edge.x + edge.dx * t, z = edge.z + edge.dz * t
      const nx = -edge.dz, nz = edge.dx
      for (const side of [1, -1]) {
        const bx = x + nx * side * 3.5, bz = z + nz * side * 3.5
        if (!fits(bx, bz, 1.5) || blocked(bx, bz, 1.4)) continue
        const y = heightAt(bx, bz)
        if (!Number.isFinite(y)) continue
        const heights = [-1, 1].flatMap(k => [
          heightAt(bx + edge.dx * k, bz + edge.dz * k),
          heightAt(bx + nx * k * .4, bz + nz * k * .4)
        ])
        if (heights.some(h => !Number.isFinite(h) || Math.abs(h - y) > .22)) continue
        const angle = Math.atan2(nx * side, nz * side)
        placements.push({ name: 'bench', x: bx, y, z: bz, angle, sx: .17, sy: .21, sz: .22 })
        const tx = bx + edge.dx * 2.8, tz = bz + edge.dz * 2.8
        if (fits(tx, tz, .75) && !blocked(tx, tz, .75)) {
          const ty = heightAt(tx, tz)
          if (Number.isFinite(ty) && Math.abs(ty - y) < .3)
            placements.push({ name: 'bin', x: tx, y: ty, z: tz, angle, sx: .22, sy: .22, sz: .22 })
        }
        break
      }
    }
  }
  return placements
}

// 与城市共用园区资源包，实例层由调用方负责释放。
export function createParkFurniture(kit, areas, options) {
  return createCampusCityLayer(kit, layoutParkFurniture(areas, options))
}
