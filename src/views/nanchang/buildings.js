import * as T from 'three'

// 南昌建筑数据是米制局部坐标，网页场景采用十米级单位。
const COORDINATE_SCALE = 0.1
const HEIGHT_SCALE = 0.1
const MAX_FOOTPRINT = 90
// 市域总览相机距离数公里，原始米制楼高在视图中会收缩成白点。
// 保留真实轮廓位置，给远景体量做展示级垂向增强，近景仍使用原始比例。
const FAR_HEIGHT_BOOST = 8.5
const LANDMARK_CLEARANCE = 9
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

function windowTexture() {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const context = canvas.getContext('2d')
  context.fillStyle = '#d7e0d8'
  context.fillRect(0, 0, 128, 128)
  context.strokeStyle = 'rgba(71,103,95,.3)'
  context.lineWidth = 2
  for (let row = 0; row < 8; row++) {
    for (let column = 0; column < 8; column++) {
      const x = column * 16 + 3
      const y = row * 16 + 3
      context.fillStyle = row % 3 === 0 ? '#a6c6bc' : '#8fb6ab'
      context.fillRect(x, y, 10, 9)
      context.strokeRect(x, y, 10, 9)
    }
  }
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.wrapS = T.RepeatWrapping
  texture.wrapT = T.RepeatWrapping
  texture.anisotropy = 2
  return texture
}

function makeInstances(features, heightAt, boost) {
  const geometry = new T.BoxGeometry(1, 1, 1)
  // 远景保持干净的淡青灰体量，窗格纹理只用于近景轮廓，避免缩小后产生噪点。
  // BoxGeometry 没有顶点色，Three.js 通过 instanceColor 单独提供各栋楼的颜色。
  const mesh = new T.InstancedMesh(geometry, material(0xffffff), features.length)
  mesh.name = boost > 1 ? '南昌建筑远景体量' : '南昌建筑近景体量'
  mesh.castShadow = false
  mesh.receiveShadow = true
  // The instances span the entire city. Keep this single draw call from being
  // culled by the unit box bounds before Three.js has a chance to expand them.
  mesh.frustumCulled = false
  const matrix = new T.Matrix4()
  const position = new T.Vector3()
  const scale = new T.Vector3()
  const color = new T.Color()
  const quaternion = new T.Quaternion()
  features.forEach((feature, index) => {
    const base = Math.max(.3, Number(heightAt(feature.cx, feature.cz)) || .3)
    const height = Math.max(boost > 1 ? 4.5 : 1.2, Math.min(96, feature.height * HEIGHT_SCALE * boost))
    position.set(feature.cx, base + height / 2, feature.cz)
    const overviewScale = boost > 1 ? 1.3 : 1
    scale.set(boost > 1 ? Math.max(2.8, feature.width * overviewScale) : feature.width, height, boost > 1 ? Math.max(2.8, feature.depth * overviewScale) : feature.depth)
    matrix.compose(position, quaternion, scale)
    mesh.setMatrixAt(index, matrix)
    const tone = feature.height > 40 ? 0x93aaa5 : feature.height > 18 ? 0xa6bbb4 : 0xb9cbc3
    color.setHex(tone)
    mesh.setColorAt(index, color)
  })
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  return mesh
}

function makeFootprintMesh(features, heightAt) {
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
  const pushWallUv = (width, height) => {
    // 贴图包含 8 × 8 个窗格，按约 3 米窗间距、3.2 米层高计算完整窗格数。
    const u = Math.max(1, Math.round(width / .3)) / 8
    const v = Math.max(1, Math.round(height / .32)) / 8
    uvs.push(0, 0, 0, v, u, v, 0, 0, u, v, u, 0)
  }
  const pushRoofTriangle = (a, b, c, color) => {
    roofPositions.push(...a, ...b, ...c)
    for (let i = 0; i < 3; i++) roofColors.push(color[0], color[1], color[2])
    const scale = .08
    roofUvs.push(a[0] * scale, a[2] * scale, b[0] * scale, b[2] * scale, c[0] * scale, c[2] * scale)
  }
  for (const feature of features) {
    const base = Number(heightAt(feature.cx, feature.cz)) || 0
    const height = feature.height * HEIGHT_SCALE
    const ring = feature.points.map(([x, z]) => new T.Vector2(x, z))
    if (T.ShapeUtils.isClockWise(ring)) ring.reverse()
    const wall = feature.height > 40 ? [0.42, 0.57, 0.52] : feature.height > 18 ? [0.55, 0.67, 0.61] : [0.68, 0.74, 0.69]
    const roof = feature.height > 40 ? [0.32, 0.48, 0.45] : [0.63, 0.69, 0.61]
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length
      const a = ring[i], b = ring[j]
      const loA = [a.x, base, a.y], loB = [b.x, base, b.y]
      const hiA = [a.x, base + height, a.y], hiB = [b.x, base + height, b.y]
      pushTriangle(loA, hiA, hiB, wall)
      pushTriangle(loA, hiB, loB, wall)
      pushWallUv(a.distanceTo(b), height)
    }
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(ring, [])) {
      pushRoofTriangle(
        [ring[a].x, base + height, ring[a].y],
        [ring[c].x, base + height, ring[c].y],
        [ring[b].x, base + height, ring[b].y],
        roof
      )
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geometry.computeVertexNormals()
  const wallMesh = new T.Mesh(geometry, material(0xffffff, { vertexColors: true, map: windowTexture(), side: T.DoubleSide }))
  wallMesh.castShadow = false
  wallMesh.receiveShadow = true

  const roofGeometry = new T.BufferGeometry()
  roofGeometry.setAttribute('position', new T.Float32BufferAttribute(roofPositions, 3))
  roofGeometry.setAttribute('color', new T.Float32BufferAttribute(roofColors, 3))
  roofGeometry.setAttribute('uv', new T.Float32BufferAttribute(roofUvs, 2))
  roofGeometry.computeVertexNormals()
  const roofMesh = new T.Mesh(roofGeometry, material(0xffffff, { vertexColors: true, side: T.DoubleSide, roughness: .95 }))
  roofMesh.castShadow = false
  roofMesh.receiveShadow = true

  const group = new T.Group()
  group.name = '南昌建筑真实外轮廓与屋顶'
  group.add(wallMesh, roofMesh)
  return group
}

/**
 * 远景使用一个实例网格，近景从米制的 [高度, xz 轮廓] 构建合并墙面和屋顶。
 */
export function createBuildings(rows = [], data = {}, heightAt = () => 0, places = [], blocks) {
  const root = new T.Group()
  root.name = '南昌公开建筑轮廓'
  const features = []
  const reserved = places.filter(place => Number.isFinite(place.x) && Number.isFinite(place.z))
  const outline = Array.isArray(data?.outline) ? centerAndExtent(data.outline)?.points : null
  for (const row of rows) {
    const heightMeters = Array.isArray(row) ? Number(row[0]) : Number(row?.height)
    const flat = Array.isArray(row) ? row[1] : row?.points
    if (!Number.isFinite(heightMeters) || !Array.isArray(flat)) continue
    const footprint = centerAndExtent(flat)
    if (!footprint || (outline && !insideRing(outline, footprint.cx, footprint.cz))) continue
    if (footprint.width < .35 || footprint.depth < .35) continue
    // 地标模型在 atlas 中统一缩放到约 7–10 个场景单位。此前误用 120
    // 会把中心城区整片建筑删掉，近景看起来又回到了平面底图。
    if (reserved.some(({ x, z }) => overlaps(footprint, x, z, LANDMARK_CLEARANCE))) continue
    features.push({
      ...footprint,
      width: Math.min(MAX_FOOTPRINT, Math.max(1.2, footprint.width)),
      depth: Math.min(MAX_FOOTPRINT, Math.max(1.2, footprint.depth)),
      height: Math.max(1, Math.min(720, heightMeters))
    })
  }
  const far = makeInstances(features, heightAt, FAR_HEIGHT_BOOST)
  const near = makeFootprintMesh(features, heightAt)
  root.add(far, near)
  near.visible = false
  root.userData.count = features.length
  root.userData.source = 'OpenFreeMap / OpenStreetMap building footprints'

  function update(x = 0, z = 0, distance = 99999, firstPerson = false) {
    const close = firstPerson || distance < 5200
    far.visible = !close
    near.visible = close
  }

  function dispose() {
    root.traverse(node => {
      if (!node.isMesh) return
      node.geometry?.dispose?.()
      if (Array.isArray(node.material)) node.material.forEach(item => item.dispose?.())
      else {
        node.material?.map?.dispose?.()
        node.material?.dispose?.()
      }
    })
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
