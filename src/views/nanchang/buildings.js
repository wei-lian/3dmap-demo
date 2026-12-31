import * as T from 'three'

// 南昌建筑数据是米制局部坐标，网页场景采用十米级单位。
const COORDINATE_SCALE = 0.1
const HEIGHT_SCALE = 0.1
const MAX_FOOTPRINT = 90
const BUILDING_CHUNK = 64
// 仅为已单独建模的主体保留空间，场景单位为十米。
export const LANDMARK_BOUNDS = {
  tengwang: [4.8, 5.6],
  shengjin: [1.6, 1.6],
  'nanchang-star': [8.3, 1.8],
  'bayi-square': [4.3, 4.3],
  'bayi-museum': [2.45, 1.45],
  'jiangxi-museum': [8.1, 8.8],
  wanshougong: [1.7, 1.8]
}
const SPATIAL_CELL = 16

function centerAndExtent(flat) {
  const points = []
  for (let i = 0; i + 1 < flat.length; i += 2) {
    const x = Number(flat[i]) * COORDINATE_SCALE
    const z = Number(flat[i + 1]) * COORDINATE_SCALE
    const prev = points[points.length - 1]
    if (Number.isFinite(x) && Number.isFinite(z) && (!prev || x !== prev[0] || z !== prev[1])) points.push([x, z])
  }
  if (points.length > 1) {
    const first = points[0], last = points[points.length - 1]
    if (Math.abs(first[0] - last[0]) < .001 && Math.abs(first[1] - last[1]) < .001) points.pop()
  }
  if (points.length < 3) return null
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
  let cx = 0, cz = 0
  for (const [x, z] of points) {
    minX = Math.min(minX, x)
    maxX = Math.max(maxX, x)
    minZ = Math.min(minZ, z)
    maxZ = Math.max(maxZ, z)
    cx += x
    cz += z
  }
  return { points, cx: cx / points.length, cz: cz / points.length, width: maxX - minX, depth: maxZ - minZ, minX, maxX, minZ, maxZ }
}

function insideRing(ring, x, z) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j]
    const crossed = (zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi
    if (crossed) inside = !inside
  }
  return inside
}

function overlaps(feature, x, z, margin) {
  if (x < feature.minX - margin || x > feature.maxX + margin || z < feature.minZ - margin || z > feature.maxZ + margin) return false
  const ring = feature.points
  if (insideRing(ring, x, z)) return true
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[j], [bx, bz] = ring[i]
    const dx = bx - ax, dz = bz - az
    const lengthSquared = dx * dx + dz * dz
    const t = lengthSquared ? T.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / lengthSquared, 0, 1) : 0
    if ((x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2 <= margin * margin + 1e-12) return true
  }
  return false
}

function material(color, options = {}) {
  return new T.MeshStandardMaterial({ color, roughness: .88, metalness: .02, ...options })
}

// 坡地建筑的墙基延伸到轮廓最低处，屋顶保持水平。
function foundationHeight(feature, heightAt, base) {
  return feature.points.reduce((lowest, [x, z]) => {
    const height = heightAt(x, z)
    return Number.isFinite(height) ? Math.min(lowest, height) : lowest
  }, base)
}

const FACADES = [
  { name: '住宅', wall: '#d3c7b3', trim: '#b7aa96', glass: ['#67777c', '#79858a', '#8a9698'], width: .38, floor: .31 },
  { name: '石材', wall: '#c7bca8', trim: '#a89b89', glass: ['#596e76', '#71838a', '#829198'], width: .46, floor: .36 },
  { name: '砖墙', wall: '#ab806e', trim: '#926958', glass: ['#536369', '#69797a', '#819090'], width: .35, floor: .30 },
  { name: '玻璃', wall: '#71838b', trim: '#a0a9a9', glass: ['#526b7b', '#657f8f', '#748c99'], width: .30, floor: .34 }
]
const ROOF_COLORS = [0x827d72, 0x8b8b83, 0x797f82, 0x927d6b, 0x69757b]
const ROOF_TINTS = ROOF_COLORS.map(color => new T.Color(color).toArray())

// 用建筑位置固定立面样式，避免相机移动时外观变化。
export function buildingFacadeStyle(feature) {
  const hash = Math.abs(Math.floor(feature.cx * 13 + feature.cz * 31)) % 100
  if (feature.height >= 40) return 3
  if (feature.height >= 18) return hash < 28 ? 3 : hash < 65 ? 0 : 1
  return hash < 53 ? 0 : hash < 80 ? 1 : 2
}

// Only simple, low-rise footprints receive pitched roofs. The remaining
// buildings use flat roofs with small parapets and occasional stair enclosures.
export function buildingRoofStyle(feature) {
  const seed = Math.abs(Math.floor(feature.cx * 37 + feature.cz * 19))
  const short = Math.min(feature.width, feature.depth)
  const long = Math.max(feature.width, feature.depth)
  if (feature.height <= 12 && feature.points.length === 4 && short >= .65 && long <= 3.2 && seed % 5 === 0) return 'pitched'
  return short >= .9 ? 'flat-detailed' : 'flat'
}

function windowTexture(style) {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const context = canvas.getContext('2d')
  const facade = FACADES[style]
  context.fillStyle = facade.wall
  context.fillRect(0, 0, 256, 256)
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4; column++) {
      const x = column * 64, y = row * 64
      const seed = (row * 17 + column * 29 + style * 7) % 13
      context.fillStyle = facade.trim
      context.fillRect(x, y + 61, 64, style === 3 ? 3 : 1)
      // 玻璃幕墙与住宅开窗使用不同的窗墙比例和分格。
      const left = style === 3 ? 2 : style === 1 ? 13 : 15
      const top = style === 3 ? 3 : 12
      const width = 64 - left * 2, height = style === 3 ? 53 : 35
      context.fillStyle = '#5e6060'
      context.fillRect(x + left - 1, y + top - 2, width + 2, height + 3)
      const glass = context.createLinearGradient(0, y + top, 0, y + top + height)
      glass.addColorStop(0, facade.glass[seed % 3])
      glass.addColorStop(1, facade.glass[(seed + 1) % 3])
      context.fillStyle = glass
      context.fillRect(x + left, y + top, width, height)
      context.fillStyle = style === 3 ? facade.trim : '#b5b0a5'
      context.fillRect(x + 31, y + top, 2, height)
      if (style !== 3) {
        context.fillStyle = facade.trim
        context.fillRect(x + left - 3, y + top + height, width + 6, 3)
        if (seed === 2 || seed === 8) {
          context.fillStyle = 'rgba(209,199,178,.52)'
          context.fillRect(x + left + 2, y + top + 2, width * .3, height - 4)
        }
      }
    }
  }
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.wrapS = T.RepeatWrapping
  texture.wrapT = T.RepeatWrapping
  texture.anisotropy = 4
  return texture
}

function makeFarFootprints(chunks, heightAt) {
  // 远景仍沿真实轮廓生成墙面，避免用轴对齐包围盒把斜街建筑放大。
  const positions = [], colors = [], color = new T.Color()
  function tri(a, b, c, ink) {
    positions.push(...a, ...b, ...c)
    color.setHex(ink)
    for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b)
  }
  for (const chunk of chunks) {
    chunk.farStart = positions.length / 3
    for (const feature of chunk.features) {
    const base = Number(heightAt(feature.cx, feature.cz)) || 0
    const footing = foundationHeight(feature, heightAt, base)
    const top = base + feature.height * HEIGHT_SCALE
    const ring = feature.points.map(([x, z]) => new T.Vector2(x, z))
    if (T.ShapeUtils.isClockWise(ring)) ring.reverse()
    const ink = [0xd0c6b5, 0xc1c8c1, 0xc5afa0, 0xa1b2ba][feature.facadeStyle]
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length]
      const loA = [a.x, footing, a.y], loB = [b.x, footing, b.y]
      const hiA = [a.x, top, a.y], hiB = [b.x, top, b.y]
      tri(loA, hiA, hiB, ink); tri(loA, hiB, loB, ink)
    }
    const roof = ROOF_COLORS[Math.abs(Math.floor(feature.cx * 37 + feature.cz * 19)) % ROOF_COLORS.length]
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(ring, [])) {
      tri([ring[a].x, top, ring[a].y], [ring[c].x, top, ring[c].y], [ring[b].x, top, ring[b].y], roof)
    }
    }
    chunk.farEnd = positions.length / 3
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  const mesh = new T.Mesh(geometry, material(0xffffff, { vertexColors: true, side: T.DoubleSide }))
  mesh.name = '南昌建筑远景轮廓'
  return mesh
}

function makeFootprintMesh(features, heightAt, wallMaterial, roofMaterial) {
  const positions = []
  const colors = []
  const uvs = []
  const roofPositions = []
  const roofColors = []
  const roofUvs = []
  const pushTriangle = (a, b, c, color) => {
    positions.push(...a, ...b, ...c)
    for (let i = 0; i < 3; i++) colors.push(color[0], color[1], color[2])
  }
  const pushWallUv = (width, height, style, offset) => {
    // 每幅贴图包含 4 × 4 个窗格，依照不同立面的柱距和层高铺设。
    const facade = FACADES[style]
    const u = Math.max(1, Math.round(width / facade.width)) / 4
    const v = Math.max(1, Math.round(height / facade.floor)) / 4
    const u0 = (offset % 4) / 4, v0 = (Math.floor(offset / 4) % 4) / 4
    uvs.push(u0, v0, u0, v0 + v, u0 + u, v0 + v, u0, v0, u0 + u, v0 + v, u0 + u, v0)
  }
  const pushRoofTriangle = (a, b, c, color) => {
    roofPositions.push(...a, ...b, ...c)
    for (let i = 0; i < 3; i++) roofColors.push(color[0], color[1], color[2])
    const scale = .08
    roofUvs.push(a[0] * scale, a[2] * scale, b[0] * scale, b[2] * scale, c[0] * scale, c[2] * scale)
  }
  const roofQuad = (a, b, c, d, color) => {
    pushRoofTriangle(a, b, c, color)
    pushRoofTriangle(a, c, d, color)
  }
  const roofPoint = (point, y) => [point.x, y, point.y]
  function flatRoofDetails(ring, top, feature, roof, seed) {
    // Narrow parapets follow the actual polygon rather than its bounding box.
    const center = new T.Vector2(feature.cx, feature.cz)
    const cap = roof.map(c => Math.min(1, c * 1.16))
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length]
      const inset = p => p.clone().add(center.clone().sub(p).normalize().multiplyScalar(.035))
      const ai = inset(a), bi = inset(b), h = .065
      roofQuad(roofPoint(a, top), roofPoint(a, top + h), roofPoint(b, top + h), roofPoint(b, top), cap)
      roofQuad(roofPoint(a, top + h), roofPoint(ai, top + h), roofPoint(bi, top + h), roofPoint(b, top + h), cap)
    }
    if (feature.width * feature.depth < 2.4 || seed % 3 === 0) return
    // A small rooftop stair enclosure is included only when all corners fit.
    const w = Math.min(.32, feature.width * .15), d = Math.min(.30, feature.depth * .15)
    const corners = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, z]) => new T.Vector2(center.x + x, center.y + z))
    if (!corners.every(p => insideRing(feature.points, p.x, p.y))) return
    const wall = roof.map(c => Math.min(1, c * .86))
    for (let i = 0; i < 4; i++) {
      const a = corners[i], b = corners[(i + 1) % 4]
      roofQuad(roofPoint(a, top), roofPoint(a, top + .23), roofPoint(b, top + .23), roofPoint(b, top), wall)
    }
    roofQuad(...corners.map(p => roofPoint(p, top + .23)), cap)
  }
  function pitchedRoof(ring, top, roof) {
    // Reorder so the two long sides face one another. The ridge remains
    // inside the footprint, even for rotated rectangular buildings.
    let points = [...ring]
    if (points[0].distanceTo(points[1]) < points[1].distanceTo(points[2])) points = [...points.slice(1), points[0]]
    const [a, b, c, d] = points
    const ridge = (t, y) => {
      const p = a.clone().lerp(b, t).add(d.clone().lerp(c, t)).multiplyScalar(.5)
      return roofPoint(p, y)
    }
    const rise = Math.min(.30, Math.min(a.distanceTo(d), b.distanceTo(c)) * .23)
    const ra = ridge(.18, top + rise), rb = ridge(.82, top + rise)
    const shade = roof.map(v => v * .85), light = roof.map(v => Math.min(1, v * 1.13))
    roofQuad(roofPoint(a, top), roofPoint(b, top), rb, ra, shade)
    roofQuad(roofPoint(d, top), ra, rb, roofPoint(c, top), light)
    pushRoofTriangle(roofPoint(a, top), ra, roofPoint(d, top), roof)
    pushRoofTriangle(roofPoint(b, top), roofPoint(c, top), rb, roof)
  }
  const groups = []
  const ordered = [...features].sort((a, b) => a.facadeStyle - b.facadeStyle)
  for (const feature of ordered) {
    const base = Number(heightAt(feature.cx, feature.cz)) || 0
    const footing = foundationHeight(feature, heightAt, base)
    const height = feature.height * HEIGHT_SCALE
    const ring = feature.points.map(([x, z]) => new T.Vector2(x, z))
    if (T.ShapeUtils.isClockWise(ring)) ring.reverse()
    const style = feature.facadeStyle
    const seed = Math.abs(Math.floor(feature.cx * 37 + feature.cz * 19))
    const brightness = .78 + (seed % 7) * .032
    const wall = [brightness, brightness, brightness]
    const roof = ROOF_TINTS[(seed + style) % ROOF_TINTS.length]
    const start = positions.length / 3
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length
      const a = ring[i], b = ring[j]
      const loA = [a.x, footing, a.y], loB = [b.x, footing, b.y]
      const hiA = [a.x, base + height, a.y], hiB = [b.x, base + height, b.y]
      pushTriangle(loA, hiA, hiB, wall)
      pushTriangle(loA, hiB, loB, wall)
      pushWallUv(a.distanceTo(b), height + base - footing, style, seed + i)
    }
    const roofStyle = buildingRoofStyle(feature)
    if (roofStyle === 'pitched') {
      pitchedRoof(ring, base + height, roof)
    } else {
      for (const [a, b, c] of T.ShapeUtils.triangulateShape(ring, [])) {
        pushRoofTriangle(
          [ring[a].x, base + height, ring[a].y],
          [ring[c].x, base + height, ring[c].y],
          [ring[b].x, base + height, ring[b].y],
          roof
        )
      }
      if (roofStyle === 'flat-detailed') flatRoofDetails(ring, base + height, feature, roof, seed)
    }
    const count = positions.length / 3 - start
    const previous = groups[groups.length - 1]
    if (previous?.materialIndex === style) previous.count += count
    else groups.push({ start, count, materialIndex: style })
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  for (const group of groups) geometry.addGroup(group.start, group.count, group.materialIndex)
  geometry.computeVertexNormals()
  const wallMesh = new T.Mesh(geometry, wallMaterial)
  wallMesh.castShadow = false
  wallMesh.receiveShadow = true

  const roofGeometry = new T.BufferGeometry()
  roofGeometry.setAttribute('position', new T.Float32BufferAttribute(roofPositions, 3))
  roofGeometry.setAttribute('color', new T.Float32BufferAttribute(roofColors, 3))
  roofGeometry.setAttribute('uv', new T.Float32BufferAttribute(roofUvs, 2))
  roofGeometry.computeVertexNormals()
  const roofMesh = new T.Mesh(roofGeometry, roofMaterial)
  roofMesh.castShadow = false
  roofMesh.receiveShadow = true

  const group = new T.Group()
  group.name = '南昌建筑真实外轮廓与屋顶'
  group.add(wallMesh, roofMesh)
  return group
}

// OpenFreeMap 对缺少高度标签的多数轮廓使用 5 米默认值。狭长的大型轮廓
// 在近景按占地面积给出保守的展示高度，已有高度的轮廓保持原值。
export function displayBuildingHeight(height, footprint) {
  if (height !== 5) return height
  const width = footprint.width * 10, depth = footprint.depth * 10
  const area = width * depth
  const ratio = Math.max(width, depth) / Math.max(1, Math.min(width, depth))
  if (area < 180 || ratio < 1.8 || area > 4000) return height
  return Math.min(26, 8 + Math.floor(area / 100) * 2)
}

// 按固定网格合并轮廓，缩放和漫游只绘制相机周围的网格。
function buildingCells(features) {
  const cells = new Map()
  for (const feature of features) {
    const ix = Math.floor(feature.cx / BUILDING_CHUNK), iz = Math.floor(feature.cz / BUILDING_CHUNK)
    const key = `${ix}:${iz}`
    if (!cells.has(key)) cells.set(key, { ix, iz, features: [] })
    cells.get(key).features.push(feature)
  }
  return [...cells.values()].map(({ ix, iz, features }) => ({
    x: (ix + .5) * BUILDING_CHUNK, z: (iz + .5) * BUILDING_CHUNK, features
  }))
}

// 同一网格共用远景轮廓和近景立面，切换时避免重复绘制。
function makeBuildingChunks(cells, heightAt) {
  const wall = FACADES.map((facade, style) => {
    const result = material(0xffffff, { vertexColors: true, map: windowTexture(style), side: T.DoubleSide })
    result.name = `南昌建筑${facade.name}立面`
    return result
  })
  const roof = material(0xffffff, { vertexColors: true, side: T.DoubleSide, roughness: .95 })
  const group = new T.Group()
  const chunks = []
  for (const cell of cells) {
    const mesh = makeFootprintMesh(cell.features, heightAt, wall, roof)
    mesh.visible = false
    cell.mesh = mesh
    chunks.push(cell)
    group.add(mesh)
  }
  return { group, chunks }
}

/**
 * 远景使用一个实例网格，近景从米制的 [高度, xz 轮廓] 构建合并墙面和屋顶。
 */
export function createBuildings(rows = [], data = {}, heightAt = () => 0, places = [], blocks) {
  const root = new T.Group()
  root.name = '南昌公开建筑轮廓'
  const features = []
  const reserved = places.filter(place => LANDMARK_BOUNDS[place.id] && Number.isFinite(place.x) && Number.isFinite(place.z))
  const outline = Array.isArray(data?.outline) ? centerAndExtent(data.outline)?.points : null
  for (const row of rows) {
    const heightMeters = Array.isArray(row) ? Number(row[0]) : Number(row?.height)
    const flat = Array.isArray(row) ? row[1] : row?.points
    if (!Number.isFinite(heightMeters) || !Array.isArray(flat)) continue
    const footprint = centerAndExtent(flat)
    if (!footprint || (outline && !insideRing(outline, footprint.cx, footprint.cz))) continue
    if (footprint.width < .35 || footprint.depth < .35) continue
    // 仅去除与独立地标模型相交的轮廓，保留周围街区与其他景点的建筑。
    if (reserved.some(({ id, x, z }) => {
      const [halfX, halfZ] = LANDMARK_BOUNDS[id]
      return footprint.minX <= x + halfX && footprint.maxX >= x - halfX
        && footprint.minZ <= z + halfZ && footprint.maxZ >= z - halfZ
    })) continue
    const feature = {
      ...footprint,
      width: Math.min(MAX_FOOTPRINT, Math.max(1.2, footprint.width)),
      depth: Math.min(MAX_FOOTPRINT, Math.max(1.2, footprint.depth)),
      height: displayBuildingHeight(Math.max(1, Math.min(720, heightMeters)), footprint)
    }
    feature.facadeStyle = buildingFacadeStyle(feature)
    features.push(feature)
  }
  const buildingGroups = buildingCells(features)
  const far = makeFarFootprints(buildingGroups, heightAt)
  const { group: near, chunks } = makeBuildingChunks(buildingGroups, heightAt)
  // 远景按网格选择索引，保留近处以外的天际线和建筑轮廓。
  const vertexCount = far.geometry.attributes.position.count
  const Index = vertexCount > 65535 ? Uint32Array : Uint16Array
  const farIndex = new T.BufferAttribute(new Index(vertexCount), 1).setUsage(T.DynamicDrawUsage)
  for (let i = 0; i < vertexCount; i++) farIndex.array[i] = i
  far.geometry.setIndex(farIndex)
  root.add(far, near)
  near.visible = false
  root.userData.count = features.length
  root.userData.source = 'OpenFreeMap / OpenStreetMap building footprints'

  function update(x = 0, z = 0, distance = 99999, firstPerson = false) {
    const close = firstPerson || distance < 5200
    near.visible = close
    const radius = firstPerson ? 65 : Math.max(85, Math.min(4000, distance * 1.6 + 60))
    let changed = false
    for (const chunk of chunks) {
      const dx = Math.max(0, Math.abs(chunk.x - x) - BUILDING_CHUNK / 2)
      const dz = Math.max(0, Math.abs(chunk.z - z) - BUILDING_CHUNK / 2)
      const detailed = close && dx * dx + dz * dz <= radius * radius
      if (chunk.mesh.visible !== detailed) changed = true
      chunk.mesh.visible = detailed
    }
    if (changed) {
      let count = 0
      for (const chunk of chunks) if (!chunk.mesh.visible) {
        for (let i = chunk.farStart; i < chunk.farEnd; i++) farIndex.array[count++] = i
      }
      far.geometry.setDrawRange(0, count)
      far.visible = count > 0
      farIndex.clearUpdateRanges()
      if (count) { farIndex.addUpdateRange(0, count); farIndex.needsUpdate = true }
    }
  }

  function dispose() {
    const materials = new Set()
    root.traverse(node => {
      if (!node.isMesh) return
      node.geometry?.dispose?.()
      for (const item of Array.isArray(node.material) ? node.material : [node.material]) if (item) materials.add(item)
    })
    for (const item of materials) { item.map?.dispose?.(); item.dispose?.() }
    root.clear()
    cells.clear()
  }

  // 建筑轮廓的轻量空间索引，用于第一视角出生点和步行移动时的碰撞检测。
  // 查询只遍历命中网格单元的建筑，避免每次按键扫描全部建筑。
  const cells = new Map()
  const cellKey = (ix, iz) => `${ix}:${iz}`
  const addCell = (ix, iz, feature) => {
    const key = cellKey(ix, iz)
    const list = cells.get(key)
    if (list) list.push(feature)
    else cells.set(key, [feature])
  }
  for (const feature of features) {
    const minCellX = Math.floor(feature.minX / SPATIAL_CELL)
    const maxCellX = Math.floor(feature.maxX / SPATIAL_CELL)
    const minCellZ = Math.floor(feature.minZ / SPATIAL_CELL)
    const maxCellZ = Math.floor(feature.maxZ / SPATIAL_CELL)
    for (let ix = minCellX; ix <= maxCellX; ix++) {
      for (let iz = minCellZ; iz <= maxCellZ; iz++) addCell(ix, iz, feature)
    }
  }
  function blocked(x, z, margin = 0) {
    const px = Number(x), pz = Number(z)
    if (!Number.isFinite(px) || !Number.isFinite(pz)) return false
    const safeMargin = Number.isFinite(margin) ? Math.max(0, margin) : 0
    const minCellX = Math.floor((px - safeMargin) / SPATIAL_CELL)
    const maxCellX = Math.floor((px + safeMargin) / SPATIAL_CELL)
    const minCellZ = Math.floor((pz - safeMargin) / SPATIAL_CELL)
    const maxCellZ = Math.floor((pz + safeMargin) / SPATIAL_CELL)
    for (let ix = minCellX; ix <= maxCellX; ix++) {
      for (let iz = minCellZ; iz <= maxCellZ; iz++) {
        for (const feature of cells.get(cellKey(ix, iz)) || []) {
          if (overlaps(feature, px, pz, safeMargin)) return true
        }
      }
    }
    return false
  }

  // Keep the optional binary parameter explicit for callers that later add
  // measured block cells. The current public vector layer is self-contained.
  root.userData.blocks = blocks || null
  return { root, update, dispose, blocked }
}

export { centerAndExtent }
