import { createParkBlocker } from '../city-life/park-blocker.js'
import { layoutParkFurniture } from '../city-life/park-furniture.js'

function nearRing(ring, x, z, radius) {
  let inside = false
  for (let i = 0, j = ring.length - 2; i + 1 < ring.length; j = i, i += 2) {
    const ax = ring[j], az = ring[j+1], bx = ring[i], bz = ring[i+1]
    if ((az > z) !== (bz > z) && x < ax + (bx-ax) * (z-az) / (bz-az)) inside = !inside
    const dx = bx-ax, dz = bz-az
    const t = Math.max(0, Math.min(1, ((x-ax)*dx + (z-az)*dz) / (dx*dx + dz*dz || 1)))
    if ((x-ax-t*dx)**2 + (z-az-t*dz)**2 <= radius*radius) return true
  }
  return inside
}

// 全部输入及输出使用米。地形高度和坡度在主线程按实际地面采样。
export function prepareParkLayout({ cityData, buildings, blocks, areas, reservations = [] }) {
  const blocked = createParkBlocker({ ...cityData, buildings, blocks })
  const placements = []
  for (const [kind, raw] of areas) {
    if (!['park', 'garden', 'recreation_ground'].includes(kind) || !Array.isArray(raw?.[0])) continue
    const [outer, ...holes] = raw
    const localBlocked = (x, z, r) => blocked(x, z, r)
      || holes.some(ring => nearRing(ring, x, z, r))
      || reservations.some(b => x+r >= b[0] && x-r <= b[2] && z+r >= b[1] && z-r <= b[3])
    placements.push(...layoutParkFurniture([[kind, outer]], { blocked: localBlocked }))
  }
  return placements
}

// 从米制布局贴合场景地形，剔除陡坡与地形外的位置。
export function fitParkLayout(placements, heightAt) {
  const result = []
  for (const item of placements) {
    const y = heightAt(item.x * .1, item.z * .1)
    if (!Number.isFinite(y)) continue
    const c = Math.cos(item.angle), s = Math.sin(item.angle)
    let valid = true
    for (const u of [-1, 1]) for (const v of [-.4, .4]) {
      const h = heightAt((item.x + c*u + s*v) * .1, (item.z - s*u + c*v) * .1)
      if (!Number.isFinite(h) || Math.abs(h-y) > .022) valid = false
    }
    if (valid) result.push({ ...item, y: y * 10 })
  }
  return result
}
