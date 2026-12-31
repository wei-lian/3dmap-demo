// 地图原始数据和查询坐标均使用米。索引按格存放道路、水域和建筑的边界。
const CELL = 160
const ROAD_WIDTHS = [26, 22, 17, 13, 10, 7, 3, 5, 8]
const key = (x, z) => `${Math.floor(x / CELL)}:${Math.floor(z / CELL)}`

function bounds(ring) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity
  for (let i = 0; i + 1 < ring.length; i += 2) {
    x0 = Math.min(x0, ring[i]); z0 = Math.min(z0, ring[i + 1])
    x1 = Math.max(x1, ring[i]); z1 = Math.max(z1, ring[i + 1])
  }
  return [x0, z0, x1, z1]
}

function distance2(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
  return (x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2
}

function inRing(ring, x, z) {
  let inside = false
  for (let i = 0, j = ring.length - 2; i + 1 < ring.length; j = i, i += 2) {
    const ax = ring[i], az = ring[i + 1], bx = ring[j], bz = ring[j + 1]
    if ((az > z) !== (bz > z) && x < ax + (bx - ax) * (z - az) / (bz - az)) inside = !inside
  }
  return inside
}

function touchesPolygon(rings, x, z, radius) {
  // 水域可有岛屿孔洞，孔洞边缘仍需留出设施半径。
  let inside = false
  for (const ring of rings) {
    if (inRing(ring, x, z)) inside = !inside
    for (let i = 0, j = ring.length - 2; i + 1 < ring.length; j = i, i += 2) {
      if (distance2(x, z, ring[j], ring[j + 1], ring[i], ring[i + 1]) <= radius * radius) return true
    }
  }
  return inside
}

// roads/streams 使用 city.json 的 [等级, 扁平坐标]，lakes 使用环数组，
// buildings 使用 buildings.json 的 [高度, 扁平轮廓]，blocks 可传街坊二进制数据。
export function createParkBlocker({ roads = [], streams = [], lakes = [], buildings = [], blocks = null } = {}) {
  const cells = new Map(), blockCells = new Map(), large = []
  function insert(item, [x0, z0, x1, z1]) {
    if (![x0, z0, x1, z1].every(Number.isFinite)) return
    item.box ??= [x0, z0, x1, z1]
    const a = Math.floor(x0 / CELL), b = Math.floor(z0 / CELL)
    const c = Math.floor(x1 / CELL), d = Math.floor(z1 / CELL)
    // 大湖或超长轮廓不复制到成千上万个格子。
    if ((c - a + 1) * (d - b + 1) > 256) { large.push(item); return }
    for (let i = a; i <= c; i++) for (let j = b; j <= d; j++) {
      const k = `${i}:${j}`
      if (!cells.has(k)) cells.set(k, [])
      cells.get(k).push(item)
    }
  }
  function lines(rows, width) {
    for (const [kind, path] of rows) {
      if (!Array.isArray(path)) continue
      const r = width(kind)
      if (!Number.isFinite(r) || r <= 0) continue
      for (let i = 2; i + 1 < path.length; i += 2) {
        const ax = path[i - 2], az = path[i - 1], bx = path[i], bz = path[i + 1]
        if (![ax, az, bx, bz].every(Number.isFinite)) continue
        const item = { type: 'line', ax, az, bx, bz, r,
          box: [Math.min(ax, bx) - r, Math.min(az, bz) - r, Math.max(ax, bx) + r, Math.max(az, bz) + r] }
        // 长斜线分段登记，避免其包围盒占满大片无关格子。
        const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / CELL))
        for (let j = 0; j < steps; j++) {
          const x = ax + (bx - ax) * j / steps, z = az + (bz - az) * j / steps
          const u = ax + (bx - ax) * (j + 1) / steps, v = az + (bz - az) * (j + 1) / steps
          insert(item, [Math.min(x, u) - r, Math.min(z, v) - r, Math.max(x, u) + r, Math.max(z, v) + r])
        }
      }
    }
  }
  lines(roads, kind => (ROAD_WIDTHS[kind] || 0) / 2 + 1.5)
  lines(streams, kind => kind ? 12 : 3.5)
  function polygon(rings) {
    if (!Array.isArray(rings) || !rings.length || !Array.isArray(rings[0]) || rings[0].length < 6) return
    insert({ type: 'polygon', rings }, bounds(rings[0]))
  }
  for (const rings of lakes) polygon(rings)
  for (const [, ring] of buildings) polygon([ring])
  let bin
  if (blocks) {
    bin = blocks instanceof DataView ? blocks : new DataView(blocks)
    if (bin.byteLength % 16) throw new Error('街坊数据不完整')
    for (let i = 0; i < bin.byteLength; i += 16) {
      const x = bin.getInt32(i, true), z = bin.getInt32(i + 4, true)
      const w = bin.getUint8(i + 8) / 2, d = bin.getUint8(i + 9) / 2
      const yaw = -bin.getInt16(i + 12, true) / 10000
      const c = Math.cos(yaw), s = Math.sin(yaw)
      const rx = Math.abs(c) * w + Math.abs(s) * d, rz = Math.abs(s) * w + Math.abs(c) * d
      // 街坊记录直接保留二进制偏移，避免为每幢示意建筑创建对象。
      for (let a = Math.floor((x - rx) / CELL); a <= Math.floor((x + rx) / CELL); a++) {
        for (let b = Math.floor((z - rz) / CELL); b <= Math.floor((z + rz) / CELL); b++) {
          const k = `${a}:${b}`
          if (!blockCells.has(k)) blockCells.set(k, [])
          blockCells.get(k).push(i)
        }
      }
    }
  }
  function touches(item, x, z, r) {
    const [x0, z0, x1, z1] = item.box
    if (x + r < x0 || z + r < z0 || x - r > x1 || z - r > z1) return false
    if (item.type === 'line') return distance2(x, z, item.ax, item.az, item.bx, item.bz) <= (item.r + r) ** 2
    if (item.type === 'polygon') return touchesPolygon(item.rings, x, z, r)
    return false
  }
  function touchesBlock(i, x, z, r) {
    const dx = x - bin.getInt32(i, true), dz = z - bin.getInt32(i + 4, true)
    const yaw = -bin.getInt16(i + 12, true) / 10000, c = Math.cos(yaw), s = Math.sin(yaw)
    const u = dx * c - dz * s, v = dx * s + dz * c
    return Math.max(0, Math.abs(u) - bin.getUint8(i + 8) / 2) ** 2 +
      Math.max(0, Math.abs(v) - bin.getUint8(i + 9) / 2) ** 2 <= r * r
  }
  return (x, z, radius = 0) => {
    if (![x, z, radius].every(Number.isFinite)) return true
    const r = Math.max(0, radius)
    if (large.some(item => touches(item, x, z, r))) return true
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) {
      for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
        const k = `${i}:${j}`
        if (cells.get(k)?.some(item => touches(item, x, z, r)) || blockCells.get(k)?.some(offset => touchesBlock(offset, x, z, r))) return true
      }
    }
    return false
  }
}
