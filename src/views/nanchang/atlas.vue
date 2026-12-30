<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js'
import { city, project, nanchangPlaces, nanchangRoads, nanchangDistricts, panoramas, panoramaSources } from './places.js'
import { loadAmapTexture } from './amap-tiles.js'
import { osmRoads } from './osm-roads.js'
import { peripheralRoads } from './peripheral-roads.js'
import { createBuildings } from './buildings.js'
import { createBlocks } from './blocks.js'
import { loadNanchangElevation } from '../../../scripts/nanchang/elevation-reader.js'
import boundaryGeo from './nanchang-boundary.json'
import './atlas.scss'

const router = useRouter()
const host = ref()
const mapOverlay = ref()
const selected = ref(null)
const query = ref('')
const firstPerson = ref(false)
const panoramaMode = ref(false)
const panoramaPlace = ref(null)
const panoramaSource = ref(panoramaSources[0])
// 三维地形作为总览默认底图，高德与卫星图层按需叠加参照。
const amapStyle = ref(7)
const amapLoading = ref(false)
const amapError = ref('')
const collapsed = ref(false)
const loading = ref(true)
const error = ref('')
const modeText = computed(() => firstPerson.value ? '第一视角漫游' : '城市总览')
// 默认先展示带 DEM 起伏的三维地形和公开建筑体量。高德影像保留为叠加参照，
// 避免一张带透明度的平面瓦片遮住地形、道路和楼群。
const layers = ref({ base: true, amap: false, roads: true, blocks: true, landmarks: true, labels: true })
const filteredPlaces = computed(() => {
  const q = query.value.trim()
  return q ? nanchangPlaces.filter(place => `${place.name}${place.category}${place.description}`.includes(q)) : nanchangPlaces
})
const filteredRoads = computed(() => {
  const q = query.value.trim()
  const list = q ? nanchangRoads.filter(road => `${road.name}${road.area}`.includes(q)) : nanchangRoads.slice(0, 8)
  return list
})

let renderer, scene, camera, orbit, pointer, raf, raycaster, pointerDown, disposed = false
let landmarkRoot, markerRoot, roadsRoot, baseRoot, waterRoot, amapRoot, amapMesh, terrainMesh
let buildingLayer
let blocksLayer
let elevationSample = null
let reliefTexture = null
let surfaceGeometry = null
let districtLabels = []
const districtLabelOffsets = {
  '东湖区': [38, -28], '西湖区': [-48, 26], '青云谱区': [45, 36], '青山湖区': [72, -18],
  '红谷滩区': [-74, -26], '新建区': [-52, -24], '湾里管理局': [-10, -28], '南昌县': [-18, 22],
  '安义县': [0, -22], '进贤县': [0, 20]
}
const interactive = []

function labelSprite(text, color = '#e7f6ef') {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 120
  const ctx = canvas.getContext('2d')
  ctx.font = '600 32px "Microsoft YaHei", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = 'rgba(255,253,242,.94)'
  ctx.roundRect(8, 8, 496, 104, 18)
  ctx.fill()
  ctx.strokeStyle = 'rgba(48,103,87,.36)'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.fillStyle = color
  ctx.fillText(text, 256, 60)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  const sprite = new T.Sprite(new T.SpriteMaterial({ map: texture, transparent: true, depthTest: false }))
  sprite.scale.set(125, 29, 1)
  sprite.renderOrder = 10
  return sprite
}

function material(color, opts = {}) {
  return new T.MeshStandardMaterial({ color, roughness: .72, metalness: .08, ...opts })
}

function makeMapTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 1280
  const ctx = canvas.getContext('2d')
  const minX = -4700, maxX = 6900, minZ = -5200, maxZ = 6000
  const mapX = x => (x - minX) / (maxX - minX) * canvas.width
  const mapY = z => (z - minZ) / (maxZ - minZ) * canvas.height
  ctx.fillStyle = '#cfdfce'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#e6ddc4'
  ctx.fillRect(mapX(-2100), mapY(-1350), mapX(2400) - mapX(-2100), mapY(1900) - mapY(-1350))
  ctx.fillStyle = '#9fc89d'
  const parks = [
    [-1850, -750, 720, 420], [-930, -1120, 560, 260], [930, -180, 620, 360],
    [170, 690, 460, 280], [-50, 1120, 600, 320], [1200, -650, 650, 300],
    [-2720, -1680, 920, 460], [2350, 1530, 960, 520], [4540, -1900, 1120, 720],
    [-3800, 2670, 820, 640]
  ]
  for (const [x, z, w, h] of parks) {
    ctx.beginPath()
    ctx.roundRect(mapX(x - w / 2), mapY(z - h / 2), w / (maxX - minX) * canvas.width, h / (maxZ - minZ) * canvas.height, 28)
    ctx.fill()
  }
  ctx.save()
  ctx.strokeStyle = '#58b8c0'
  ctx.lineWidth = 70
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(mapX(-900), mapY(-5200))
  ctx.bezierCurveTo(mapX(-1180), mapY(-3700), mapX(-520), mapY(-2150), mapX(-850), mapY(-700))
  ctx.bezierCurveTo(mapX(-1180), mapY(1200), mapX(-700), mapY(3800), mapX(-980), mapY(6000))
  ctx.stroke()
  ctx.strokeStyle = '#9bd9d3'
  ctx.lineWidth = 18
  ctx.stroke()
  ctx.restore()
  const lakes = [[-100, 675, 420, 230], [1130, -140, 590, 260], [-2550, -1530, 280, 160]]
  for (const [x, z, w, h] of lakes) {
    ctx.fillStyle = '#85cbd0'
    ctx.beginPath()
    ctx.ellipse(mapX(x), mapY(z), w / (maxX - minX) * canvas.width / 2, h / (maxZ - minZ) * canvas.height / 2, -.16, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.save()
  ctx.lineCap = 'round'
  for (const road of nanchangRoads) {
    ctx.strokeStyle = road.rank === 1 ? '#d48f78' : '#e1b68d'
    ctx.lineWidth = road.rank === 1 ? 15 : 9
    const len = road.length * 1.95
    const dx = Math.cos(road.angle) * len / 2
    const dz = Math.sin(road.angle) * len / 2
    ctx.beginPath()
    ctx.moveTo(mapX(road.x - dx), mapY(road.z - dz))
    ctx.lineTo(mapX(road.x + dx), mapY(road.z + dz))
    ctx.stroke()
  }
  // 将区县和主街名称压到市域纸图上，保持总览状态也能识别空间分区。
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '600 28px "Microsoft YaHei", sans-serif'
  for (const district of nanchangDistricts) {
    const x = mapX(district.x), y = mapY(district.z)
    ctx.lineWidth = 9
    ctx.strokeStyle = 'rgba(255,255,255,.7)'
    ctx.strokeText(district.name, x, y)
    ctx.fillStyle = '#315e54'
    ctx.fillText(district.name, x, y)
  }
  ctx.font = '500 17px "Microsoft YaHei", sans-serif'
  for (const road of nanchangRoads.filter(item => item.rank === 1)) {
    const x = mapX(road.x), y = mapY(road.z)
    ctx.fillStyle = 'rgba(117,72,54,.9)'
    ctx.fillText(road.name, x, y - 18)
  }
  ctx.restore()
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function makePark(x, z, width, depth, color = 0xb7d7b3, angle = 0) {
  const park = new T.Mesh(new T.BoxGeometry(width, 2, depth), material(color, { roughness: .98 }))
  park.position.set(x, cityHeight(x, z) + .25, z)
  park.rotation.y = angle
  waterRoot.add(park)
  return park
}

function makeLake(x, z, width, depth, angle = 0) {
  const lake = new T.Mesh(new T.CylinderGeometry(.5, .5, 1, 48), material(0x7ec6cb, { roughness: .24, metalness: .12, transparent: true, opacity: .88 }))
  lake.scale.set(width, 2.4, depth)
  lake.position.set(x, cityHeight(x, z) + .4, z)
  lake.rotation.y = angle
  waterRoot.add(lake)
  return lake
}

// DataV 行政区边界用于市域底图和地形裁剪。每个区县单独保留外环，
// 这样赣江两岸、南昌县和安义县的凹凸边界不会被规则外框抹平。
function boundaryRings() {
  const rings = []
  for (const feature of boundaryGeo.features || []) {
    const polygons = feature.geometry?.type === 'MultiPolygon' ? feature.geometry.coordinates : [feature.geometry?.coordinates]
    for (const polygon of polygons || []) {
      const outer = polygon?.[0]
      if (!outer || outer.length < 4) continue
      rings.push({ name: feature.properties?.name || '南昌市域', points: outer.map(([lon, lat]) => {
        const [x, z] = project({ lon, lat })
        return [x * 100, z * 100]
      }) })
    }
  }
  return rings
}
const CITY_RINGS = boundaryRings()
const CITY_OUTLINE = CITY_RINGS.flatMap(item => item.points).reduce((hull, point) => {
  hull.push(point)
  return hull
}, []).sort((a, b) => a[0] - b[0] || a[1] - b[1])

// Monotonic hull is only used for the raised shadow slab. Terrain clipping uses
// the full district rings above, so the visible outer boundary remains detailed.
function convexHull(points) {
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lower = []
  for (const point of points) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0) lower.pop()
    lower.push(point)
  }
  const upper = []
  for (const point of [...points].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0) upper.pop()
    upper.push(point)
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1))
}
const CITY_HULL = convexHull(CITY_OUTLINE)

// 以赣江河谷和梅岭山地为主的程序化高程，保留南昌平原城市的低起伏特征。
function cityHeight(x, z) {
  const riverCut = 3.6 * Math.exp(-((x + 820) ** 2) / (2 * 280 ** 2))
  const meiling = 68 * Math.exp(-(((x + 1850) / 1150) ** 2 + ((z + 850) / 760) ** 2) / 2)
  const northHills = 22 * Math.exp(-(((x - 780) / 1500) ** 2 + ((z + 2050) / 1200) ** 2) / 2)
  const southRidges = 10 * Math.exp(-(((x - 1650) / 1400) ** 2 + ((z - 1950) / 1000) ** 2) / 2)
  const undulation = 1.2 * Math.sin(x * .0021) * Math.cos(z * .0017) + .6 * Math.sin((x + z) * .003)
  const procedural = 1.8 + meiling + northHills + southRidges + undulation - riverCut
  // AWS Terrarium 高程按南昌局部投影采样。主城区按原始比例表达，
  // 65 米以上山地做温和的垂向增强，让梅岭在市域尺度也能看出起伏。
  const lon = city.center.lon + x / 9670
  const lat = city.center.lat - z / 11085
  const dem = elevationSample?.(lon, lat)
  if (Number.isFinite(dem)) {
    const height = Math.max(0, dem)
    // 南昌平原落差较小，按 1:10 的场景比例会在市域总览中被压平。
    // 公开 DEM 仍按同一套采样使用，只对垂向做展示级增强，建筑、道路、河湖
    // 都调用这个函数，因此不会出现图层各自悬空的情况。
    return .4 + height * .11 + Math.max(0, height - 65) * .34
  }
  return Math.max(.4, procedural * 1.16)
}

function pointInsideCity(x, z) {
  return CITY_RINGS.some(({ points }) => pointInsideRing(points, x, z))
}

function pointInsideRing(points, x, z) {
  let inside = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, zi] = points[i]
    const [xj, zj] = points[j]
    const crossed = (zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi
    if (crossed) inside = !inside
  }
  return inside
}

function makeTerrainSurface() {
  // ShapeGeometry 只有边界顶点，且旧实现把所有顶点高度写成 2，结果是
  // 行政区有轮廓却没有地形。用规则采样网格承载 cityHeight，并只保留市界
  // 内的三角形，低丘、梅岭和河谷在总览与近景都能产生真实的明暗起伏。
  const minX = -4700, maxX = 6900, minZ = -5200, maxZ = 6000
  const cols = 96, rows = 96
  const positions = [], uvs = [], indices = []
  const index = (col, row) => row * (cols + 1) + col
  for (let row = 0; row <= rows; row++) {
    const z = minZ + (maxZ - minZ) * row / rows
    for (let col = 0; col <= cols; col++) {
      const x = minX + (maxX - minX) * col / cols
      positions.push(x, cityHeight(x, z), z)
      // relief.webp 覆盖固定的 [-72,72] km 编译框，不能按市界外接矩形拉伸。
      uvs.push(.5 + x / 14400, .5 - z / 14400)
    }
  }
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const x = minX + (maxX - minX) * (col + .5) / cols
    const z = minZ + (maxZ - minZ) * (row + .5) / rows
    if (!pointInsideCity(x, z)) continue
    const a = index(col, row), b = index(col + 1, row), c = index(col + 1, row + 1), d = index(col, row + 1)
    indices.push(a, b, d, b, c, d)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

// 读取按市界裁剪的 DEM 三角网。文件中的 X/Z 是公里坐标，网页场景统一放大
// 为十米级单位。加载失败时回退到上面的规则网格，保证离线演示仍可启动。
async function loadNanchangSurface() {
  const response = await fetch('/nanchang/surface.bin')
  if (!response.ok) throw new Error(`南昌地形网格 ${response.status}`)
  const buffer = await response.arrayBuffer()
  const view = new DataView(buffer)
  const vertexCount = view.getUint32(0, true)
  const triangleCount = view.getUint32(4, true)
  const expected = 8 + vertexCount * 8 + triangleCount * 3 * 4
  if (!vertexCount || !triangleCount || expected > buffer.byteLength) throw new Error('南昌地形网格长度不匹配')
  const source = new Float32Array(buffer, 8, vertexCount * 2)
  const positions = new Float32Array(vertexCount * 3)
  const uvs = new Float32Array(vertexCount * 2)
  for (let index = 0; index < vertexCount; index++) {
    const x = source[index * 2] * 100
    const z = source[index * 2 + 1] * 100
    positions[index * 3] = x
    positions[index * 3 + 1] = cityHeight(x, z)
    positions[index * 3 + 2] = z
    // relief.webp spans the full [-72,72] km compiler frame. Keep the
    // source's geographic alignment instead of stretching the city extent to
    // the full image, so hillshade and land-use tint stay over the right hills.
    uvs[index * 2] = .5 + x / 14400
    uvs[index * 2 + 1] = .5 - z / 14400
  }
  const indices = new Uint32Array(buffer, 8 + vertexCount * 8, triangleCount * 3)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new T.BufferAttribute(uvs, 2))
  geometry.setIndex(new T.BufferAttribute(indices, 1))
  geometry.computeVertexNormals()
  surfaceGeometry = geometry
}

function makeWaterPolygon(points, color = 0x72bcc3) {
  const shape = new T.Shape()
  points.forEach(([x, z], index) => index ? shape.lineTo(x, -z) : shape.moveTo(x, -z))
  shape.closePath()
  const mesh = new T.Mesh(new T.ShapeGeometry(shape), material(color, { roughness: .25, metalness: .1, transparent: true, opacity: .9 }))
  mesh.rotation.x = -Math.PI / 2
  // 取最高点会让赣江和湖泊悬在山坡上，从斜视角看会误判成一张平面贴图。
  const heights = points.map(([x, z]) => cityHeight(x, z)).filter(Number.isFinite)
  const y = (heights.length ? Math.min(...heights) : 0) + .62
  mesh.position.y = y
  mesh.receiveShadow = true
  waterRoot.add(mesh)
  return mesh
}

function makeCurvedRiver() {
  const left = [], right = []
  const center = t => {
    const z = -2750 + t * 6250
    const x = -820 - 145 * Math.sin(t * Math.PI * 1.18) - 70 * Math.sin(t * Math.PI * 3.1)
    return [x, z]
  }
  for (let i = 0; i <= 32; i++) {
    const t = i / 32
    const [x, z] = center(t)
    const [nx, nz] = i === 0 ? [center(t + .01)[0] - x, center(t + .01)[1] - z] : [x - center(t - .01)[0], z - center(t - .01)[1]]
    const len = Math.hypot(nx, nz) || 1
    // 赣江主槽按约 0.55–0.8 km 的城市段宽度表达，避免把河谷画成整片水带。
    const width = 58 + 18 * Math.sin(t * Math.PI) ** 2
    left.push([x - nz / len * width, z + nx / len * width])
    right.push([x + nz / len * width, z - nx / len * width])
  }
  makeWaterPolygon([...left, ...right.reverse()], 0x68b4bf)
}

function makeDistrictBoundaries() {
  const root = new T.Group()
  const mat = new T.LineBasicMaterial({ color: 0xf5ead0, transparent: true, opacity: .72, depthWrite: false })
  const center = nanchangDistricts.reduce((sum, d) => ({ x: sum.x + d.x, z: sum.z + d.z }), { x: 0, z: 0 })
  for (const district of nanchangDistricts) {
    const radius = district.name.includes('县') ? 520 : 360
    const pts = []
    for (let i = 0; i <= 32; i++) {
      const a = i / 32 * Math.PI * 2
      const r = radius * (1 + .12 * Math.sin(a * 3 + district.x * .001))
      pts.push(new T.Vector3(district.x + Math.cos(a) * r, cityHeight(district.x, district.z) + 6, district.z + Math.sin(a) * r * .78))
    }
    const line = new T.Line(new T.BufferGeometry().setFromPoints(pts), mat)
    root.add(line)
  }
  root.name = '行政区界线（示意）'
  baseRoot.add(root)
}

function addCityBase() {
  baseRoot = new T.Group()
  // 每个区县保留真实外环，底部叠成同一座市域底盘，避免把安义、进贤裁掉。
  for (const { points } of CITY_RINGS) {
    const outline = new T.Shape()
    points.forEach(([x, z], index) => index ? outline.lineTo(x, -z) : outline.moveTo(x, -z))
    outline.closePath()
    const slab = new T.Mesh(new T.ExtrudeGeometry(outline, { depth: 18, bevelEnabled: true, bevelSegments: 2, bevelSize: 3, bevelThickness: 2 }), material(0x4a8178, { roughness: .98 }))
    slab.rotation.x = -Math.PI / 2
    slab.position.y = -18
    slab.castShadow = true
    slab.receiveShadow = true
    slab.visible = false
    baseRoot.add(slab)
  }
  const terrain = new T.Mesh(surfaceGeometry || makeTerrainSurface(), new T.MeshStandardMaterial({
    color: 0xb3cfb3,
    map: reliefTexture || makeMapTexture(),
    roughness: .96,
    metalness: 0,
    side: T.DoubleSide
  }))
  terrainMesh = terrain
  // 市域地形使用真实影像底图，关闭自身投影可避免大网格在阴影贴图中产生条带。
  terrain.castShadow = false
  terrain.receiveShadow = true
  baseRoot.add(terrain)
  const edgeMaterial = new T.LineBasicMaterial({ color: 0xe3f0df, transparent: true, opacity: .9 })
  for (const { points } of CITY_RINGS) {
      const edge = new T.LineLoop(new T.BufferGeometry().setFromPoints(points.map(([x, z]) => new T.Vector3(x, cityHeight(x, z) + 1, z))), edgeMaterial)
    baseRoot.add(edge)
  }
  scene.add(baseRoot)
  waterRoot = new T.Group()
  makePark(-1850, -750, 720, 420, 0xb3d4ad, -.08)
  makePark(-920, -1120, 560, 260, 0xb3d4ad, .16)
  makePark(930, -180, 620, 360, 0xb8d9b3, -.15)
  makePark(170, 690, 460, 280, 0xb8d9b3, .2)
  makePark(-50, 1120, 600, 320, 0xb8d9b3, -.08)
  // 赣江主河道和湖泊使用不规则多边形，避免总览时看成几块规则矩形。
  makeCurvedRiver()
  makeWaterPolygon([[-340, 540], [-220, 470], [40, 500], [170, 650], [88, 780], [-140, 820], [-300, 735]], 0x76bec4)
  makeWaterPolygon([[820, -250], [1040, -340], [1360, -270], [1435, -90], [1260, 80], [970, 18], [805, -105]], 0x76bec4)
  makeWaterPolygon([[-2700, -1580], [-2590, -1660], [-2400, -1600], [-2390, -1490], [-2550, -1425], [-2720, -1480]], 0x76bec4)
  scene.add(waterRoot)
}

function clearAmapMesh() {
  if (!amapMesh) return
  amapMesh.geometry.dispose()
  amapMesh.material.map?.dispose()
  amapMesh.material.alphaMap?.dispose()
  amapMesh.material.dispose()
  amapRoot?.remove(amapMesh)
  amapMesh = null
}

async function loadAmapBase(style = amapStyle.value, view = {}) {
  if (!amapRoot || amapLoading.value) return
  amapLoading.value = true
  amapError.value = ''
  try {
    // 南昌市域横跨约一个经度，14 级瓦片只覆盖中心城区。11 级七乘七瓦片
    // 才能同时包含安义、进贤和梅岭，再用行政区形状裁剪到市界内。
    const tileCenter = view.center || city.center
    const zoom = view.zoom ?? 11
    const grid = view.grid ?? 7
    const tile = await loadAmapTexture({ lon: tileCenter.lon, lat: tileCenter.lat, zoom, grid, style })
    clearAmapMesh()
    const [westX0, northZ0] = project({ lon: tile.west, lat: tile.north })
    const [eastX0, southZ0] = project({ lon: tile.east, lat: tile.south })
    const westX = westX0 * 100, northZ = northZ0 * 100
    const eastX = eastX0 * 100, southZ = southZ0 * 100
    // 先在瓦片画布上做行政区遮罩，再使用单张平面影像，避免多个复杂区县面互相重叠闪烁。
    const maskCanvas = document.createElement('canvas')
    maskCanvas.width = tile.texture.image.width
    maskCanvas.height = tile.texture.image.height
    const maskContext = maskCanvas.getContext('2d')
    maskContext.fillStyle = '#fff'
    for (const { points } of CITY_RINGS) {
      maskContext.beginPath()
      points.forEach(([x, z], index) => {
        const px = (x - westX) / (eastX - westX) * maskCanvas.width
        const py = (southZ - z) / (southZ - northZ) * maskCanvas.height
        index ? maskContext.lineTo(px, py) : maskContext.moveTo(px, py)
      })
      maskContext.closePath()
      maskContext.fill()
    }
    const alphaTexture = new T.CanvasTexture(maskCanvas)
    alphaTexture.colorSpace = T.SRGBColorSpace
    alphaTexture.anisotropy = 4
    // 高德影像也必须贴合地形。单张平面影像会把山体压回二维，
    // 因此使用细分网格并将每个顶点抬到同一套 cityHeight 高程。
    const amapGeometry = new T.PlaneGeometry(eastX - westX, southZ - northZ, 64, 64)
    amapGeometry.rotateX(-Math.PI / 2)
    const amapPositions = amapGeometry.getAttribute('position')
    const amapCenterX = (westX + eastX) / 2
    const amapCenterZ = (northZ + southZ) / 2
    for (let i = 0; i < amapPositions.count; i++) {
      const worldX = amapCenterX + amapPositions.getX(i)
      const worldZ = amapCenterZ + amapPositions.getZ(i)
      amapPositions.setY(i, cityHeight(worldX, worldZ) + 1.45)
    }
    amapPositions.needsUpdate = true
    amapGeometry.computeVertexNormals()
    amapMesh = new T.Mesh(
      amapGeometry,
      new T.MeshBasicMaterial({ map: tile.texture, alphaMap: alphaTexture, transparent: true, opacity: .86, depthWrite: false, side: T.DoubleSide })
    )
    amapMesh.position.set(amapCenterX, 0, amapCenterZ)
    amapRoot.add(amapMesh)
    amapRoot.visible = layers.value.amap
    if (terrainMesh) terrainMesh.visible = layers.value.base && !layers.value.amap
  } catch (cause) {
    console.warn(cause)
    amapError.value = '高德底图暂时无法加载，当前保留程序化底图'
    layers.value.amap = false
    if (terrainMesh) terrainMesh.visible = true
  } finally {
    amapLoading.value = false
  }
}

function makeRoad(road) {
  const root = new T.Group()
  root.name = road.name
  const grade = cityHeight(road.x, road.z)
  const shoulder = new T.Mesh(new T.BoxGeometry(road.length + 1.2, .08, road.width + 1.2), material(0xb66b55, { roughness: .95 }))
  shoulder.position.set(road.x, grade + .7, road.z)
  shoulder.rotation.y = road.angle
  root.add(shoulder)
  const mesh = new T.Mesh(new T.BoxGeometry(road.length, .12, road.width), material(0xf2dfb5, { roughness: .86 }))
  mesh.position.set(road.x, grade + .8, road.z)
  mesh.rotation.y = road.angle
  root.add(mesh)
  const stripeMat = material(0x6a907e, { emissive: 0x274d40, emissiveIntensity: .16 })
  for (let t = -road.length / 2 + 6; t < road.length / 2 - 6; t += 5.4) {
    const dash = new T.Mesh(new T.BoxGeometry(2.2, .07, .15), stripeMat)
    dash.position.set(road.x + Math.cos(road.angle) * t, grade + .9, road.z + Math.sin(road.angle) * t)
    dash.rotation.y = road.angle
    root.add(dash)
  }
  return root
}

// 全市建筑使用实例化 LOD。公开轮廓在后台加载，首屏先显示地形、道路和地标。
async function loadNanchangBuildingLayer() {
  if (!scene) return
  try {
    const [rows, cityData] = await Promise.all([
      fetch('/nanchang/buildings.json').then(response => {
        if (!response.ok) throw new Error(`南昌建筑数据 ${response.status}`)
        return response.json()
      }),
      fetch('/nanchang/city.json').then(response => {
        if (!response.ok) throw new Error(`南昌建筑边界 ${response.status}`)
        return response.json()
      })
    ])
    buildingLayer = createBuildings(rows, cityData, cityHeight, nanchangPlaces)
    buildingLayer.root.visible = layers.value.blocks
    scene.add(buildingLayer.root)
  } catch (cause) {
    console.warn('南昌矢量建筑暂时不可用', cause)
  }
}

// 用土地利用面编译出的示意街坊补足没有公开逐栋轮廓的城市片区，
// 与真实建筑轮廓分成独立 LOD，近景不会把示意块误当成实测建筑。
async function loadNanchangBlocksLayer() {
  if (!scene) return
  try {
    const response = await fetch('/nanchang/blocks.bin')
    if (!response.ok) throw new Error(`南昌街坊数据 ${response.status}`)
    blocksLayer = createBlocks(await response.arrayBuffer(), cityHeight, nanchangPlaces)
    scene.add(blocksLayer.root)
  } catch (cause) {
    console.warn('南昌示意街坊暂时不可用', cause)
  }
}

// OSM 中心线补足市域道路骨架。主街保留现有展示样式，中心线用于把城市边界内的
// 真实弯道、立交和外围连接道路补到总览层，几何仍属于公开参考数据。
function makeOsmRoadNetwork() {
  const groups = new Map([
    [1, { positions: [], indices: [], color: 0xd38e75, width: 3.2 }],
    [2, { positions: [], indices: [], color: 0xe0ad88, width: 2.4 }],
    [3, { positions: [], indices: [], color: 0xe8c59b, width: 1.5 }],
    [4, { positions: [], indices: [], color: 0xd8c8a8, width: .8 }]
  ])
  for (const way of [...osmRoads, ...peripheralRoads]) {
    const rank = way.highway === 'motorway' || way.highway === 'trunk' || way.highway === 'primary' ? 1 : way.highway === 'secondary' ? 2 : way.highway === 'tertiary' ? 3 : 4
    const target = groups.get(rank)
    if (!target) continue
    for (let i = 1; i < way.points.length; i++) {
      const [lonA, latA] = way.points[i - 1], [lonB, latB] = way.points[i]
      const [ax0, az0] = project({ lon: lonA, lat: latA }), [bx0, bz0] = project({ lon: lonB, lat: latB })
      const ax = ax0 * 100, az = az0 * 100, bx = bx0 * 100, bz = bz0 * 100
      if (!pointInsideCity((ax + bx) / 2, (az + bz) / 2)) continue
      const dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz)
      if (length < 2) continue
      const nx = -dz / length * target.width / 2, nz = dx / length * target.width / 2
      const yA = cityHeight(ax, az) + .5, yB = cityHeight(bx, bz) + .5
      const base = target.positions.length / 3
      target.positions.push(ax + nx, yA, az + nz, ax - nx, yA, az - nz, bx - nx, yB, bz - nz, bx + nx, yB, bz + nz)
      target.indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
  }
  const root = new T.Group()
  root.name = 'OSM道路中心线'
  for (const group of groups.values()) {
    if (!group.positions.length) continue
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(group.positions, 3))
    geometry.setIndex(group.indices)
    geometry.computeVertexNormals()
    const mesh = new T.Mesh(geometry, material(group.color, { roughness: .9, transparent: true, opacity: .84, depthWrite: false }))
    mesh.receiveShadow = true
    root.add(mesh)
  }
  return root
}

function makeLandmark(place) {
  const group = new T.Group()
  group.position.set(place.x, cityHeight(place.x, place.z), place.z)
  group.userData.place = place
  const base = new T.Mesh(new T.CylinderGeometry(94, 108, 8, 24), material(0x91b29b))
  base.position.y = 4
  group.add(base)
  const main = material(place.color)
  if (place.id === 'nanchang-star') {
    const pier = new T.Mesh(new T.BoxGeometry(28, 130, 28), main)
    pier.position.y = 65
    group.add(pier)
    const ring = new T.Mesh(new T.TorusGeometry(96, 8, 16, 64), main)
    ring.rotation.x = Math.PI / 2
    ring.position.y = 126
    group.add(ring)
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2
      const cabin = new T.Mesh(new T.SphereGeometry(10, 12, 8), material(0x8ed8d7))
      cabin.position.set(Math.cos(a) * 96, 126, Math.sin(a) * 96)
      group.add(cabin)
    }
  } else if (place.id === 'meiling') {
    for (let i = 0; i < 7; i++) {
      const cone = new T.Mesh(new T.ConeGeometry(120 - i * 10, 190 + (i % 3) * 70, 7), material(i % 2 ? 0x477f71 : 0x5d9776))
      cone.position.set((i - 3) * 74, 92 + (i % 2) * 34, (i % 3 - 1) * 72)
      group.add(cone)
    }
  } else if (place.id === 'yaohu' || place.id === 'xianghu' || place.id === 'aixihu') {
    const water = new T.Mesh(new T.CylinderGeometry(150, 165, 5, 40), material(0x2a8a9c, { transparent: true, opacity: .86, metalness: .16 }))
    water.scale.set(place.id === 'xianghu' ? 1.45 : place.id === 'aixihu' ? 1.55 : 1.2, 1, .72)
    water.position.y = 5
    group.add(water)
    const island = new T.Mesh(new T.CylinderGeometry(52, 64, 14, 18), material(place.color))
    island.position.y = 12
    group.add(island)
    if (place.id === 'aixihu') {
      const tower = new T.Mesh(new T.CylinderGeometry(11, 15, 92, 8), material(0xd5c17f))
      tower.position.set(22, 51, -14)
      group.add(tower)
      const roof = new T.Mesh(new T.ConeGeometry(22, 18, 8), material(0x5f8f7e))
      roof.position.set(22, 104, -14)
      group.add(roof)
    }
  } else if (place.id === 'tengwang') {
    const podium = new T.Mesh(new T.BoxGeometry(128, 18, 92), material(0xc8745f))
    podium.position.y = 13
    group.add(podium)
    for (let level = 0; level < 5; level++) {
      const floor = new T.Mesh(new T.BoxGeometry(92 - level * 10, 20, 68 - level * 6), main)
      floor.position.y = 32 + level * 18
      group.add(floor)
      const roof = new T.Mesh(new T.ConeGeometry(64 - level * 6, 16, 4), material(0x304b53))
      roof.rotation.y = Math.PI / 4
      roof.position.y = 44 + level * 18
      group.add(roof)
    }
  } else if (place.id === 'badashanren') {
    const wall = new T.Mesh(new T.BoxGeometry(190, 14, 118), material(0x9f886e))
    wall.position.y = 10
    group.add(wall)
    for (let i = -1; i <= 1; i++) {
      const hall = new T.Mesh(new T.BoxGeometry(42, 34, 38), main)
      hall.position.set(i * 54, 32, 0)
      group.add(hall)
    }
  } else if (place.id === 'bayi-square') {
    const plaza = new T.Mesh(new T.BoxGeometry(210, 7, 150), material(0xd8b987))
    plaza.position.y = 5
    group.add(plaza)
    const tower = new T.Mesh(new T.CylinderGeometry(15, 22, 150, 10), material(0xe2a36d))
    tower.position.y = 82
    group.add(tower)
    const star = new T.Mesh(new T.ConeGeometry(32, 50, 4), material(0xc67458))
    star.rotation.y = Math.PI / 4
    star.position.y = 170
    group.add(star)
    const pool = new T.Mesh(new T.BoxGeometry(124, 2, 18), material(0x78c5cc, { transparent: true, opacity: .82 }))
    pool.position.set(0, 9, 62)
    group.add(pool)
  } else if (place.id === 'autumn-water') {
    const square = new T.Mesh(new T.BoxGeometry(260, 6, 170), material(0xd4c7a8))
    square.position.y = 4
    group.add(square)
    for (let i = -2; i <= 2; i++) {
      const fountain = new T.Mesh(new T.CylinderGeometry(10, 14, 36, 14), material(0x79c6c6))
      fountain.position.set(i * 42, 24, 0)
      group.add(fountain)
    }
    const stage = new T.Mesh(new T.BoxGeometry(160, 18, 34), material(0x8fae9d))
    stage.position.set(0, 15, -56)
    group.add(stage)
  } else if (place.id === 'bayi-museum') {
    const hall = new T.Mesh(new T.BoxGeometry(150, 42, 82), main)
    hall.position.y = 29
    group.add(hall)
    const roof = new T.Mesh(new T.BoxGeometry(166, 8, 96), material(0x8e5d50))
    roof.position.y = 54
    group.add(roof)
    const gate = new T.Mesh(new T.BoxGeometry(42, 58, 12), material(0xc98365))
    gate.position.set(0, 34, 48)
    group.add(gate)
  } else if (place.id === 'jiangxi-museum') {
    const mainHall = new T.Mesh(new T.BoxGeometry(170, 54, 118), main)
    mainHall.position.y = 34
    group.add(mainHall)
    const wing = new T.Mesh(new T.BoxGeometry(230, 18, 46), material(0xd5ba86))
    wing.position.y = 15
    group.add(wing)
    const roof = new T.Mesh(new T.ConeGeometry(104, 32, 4), material(0x668d7e))
    roof.rotation.y = Math.PI / 4
    roof.position.y = 76
    group.add(roof)
  } else if (place.id === 'qingyunpu') {
    const courtyard = new T.Mesh(new T.BoxGeometry(190, 6, 132), material(0xb9d19f))
    courtyard.position.y = 4
    group.add(courtyard)
    const hall = new T.Mesh(new T.BoxGeometry(76, 36, 58), main)
    hall.position.set(0, 28, -10)
    group.add(hall)
    const roof = new T.Mesh(new T.ConeGeometry(58, 22, 4), material(0x5f7f68))
    roof.rotation.y = Math.PI / 4
    roof.position.set(0, 53, -10)
    group.add(roof)
    for (const x of [-70, 70]) {
      const tree = new T.Mesh(new T.ConeGeometry(20, 66, 8), material(0x538766))
      tree.position.set(x, 34, 38)
      group.add(tree)
    }
  } else if (place.id === 'laofushan') {
    const square = new T.Mesh(new T.BoxGeometry(190, 7, 150), material(0xd5c6a9))
    square.position.y = 5
    group.add(square)
    const tower = new T.Mesh(new T.CylinderGeometry(22, 32, 130, 8), material(0xc76c59))
    tower.position.y = 72
    group.add(tower)
    const cap = new T.Mesh(new T.ConeGeometry(42, 24, 8), material(0x587f71))
    cap.position.y = 142
    group.add(cap)
  } else if (place.id === 'wanshougong') {
    const platform = new T.Mesh(new T.BoxGeometry(180, 9, 125), material(0xb88f65))
    platform.position.y = 6
    group.add(platform)
    for (let i = -1; i <= 1; i++) {
      const hall = new T.Mesh(new T.BoxGeometry(48, 42, 58), main)
      hall.position.set(i * 56, 30, i === 0 ? -5 : 4)
      group.add(hall)
      const roof = new T.Mesh(new T.ConeGeometry(38, 20, 4), material(0x4f7668))
      roof.rotation.y = Math.PI / 4
      roof.position.set(i * 56, 63, i === 0 ? -5 : 4)
      group.add(roof)
    }
    const gate = new T.Mesh(new T.BoxGeometry(116, 12, 10), material(0xd8ad6d))
    gate.position.set(0, 25, 57)
    group.add(gate)
  } else if (place.id === 'zoo') {
    const park = new T.Mesh(new T.BoxGeometry(190, 8, 140), material(0x77a977))
    park.position.y = 5
    group.add(park)
    for (let i = 0; i < 5; i++) {
      const dome = new T.Mesh(new T.SphereGeometry(24, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), material(i % 2 ? 0x9dbd88 : 0xd0ba7a))
      dome.position.set(-68 + i * 34, 20, (i % 2 ? 25 : -25))
      group.add(dome)
    }
    const gate = new T.Mesh(new T.BoxGeometry(130, 18, 12), material(0xc96d5e))
    gate.position.set(0, 22, 64)
    group.add(gate)
  } else if (place.id === 'nanchang-ship') {
    const dock = new T.Mesh(new T.BoxGeometry(180, 8, 120), material(0x7da59a))
    dock.position.y = 5
    group.add(dock)
    const hull = new T.Mesh(new T.CapsuleGeometry(24, 118, 8, 16), material(0x536f73))
    hull.rotation.z = Math.PI / 2
    hull.rotation.y = Math.PI / 2
    hull.position.y = 35
    group.add(hull)
    const deck = new T.Mesh(new T.BoxGeometry(76, 9, 24), material(0xb2c4b8))
    deck.position.set(-5, 59, 0)
    group.add(deck)
    const mast = new T.Mesh(new T.CylinderGeometry(4, 5, 62, 8), material(0xd7b26c))
    mast.position.set(25, 83, 0)
    group.add(mast)
  } else if (place.id === 'haihun') {
    const mound = new T.Mesh(new T.ConeGeometry(108, 38, 12), material(0x7ca179))
    mound.scale.z = .72
    mound.position.y = 20
    group.add(mound)
    const museum = new T.Mesh(new T.BoxGeometry(125, 38, 75), material(0xb98c68))
    museum.position.set(0, 40, 54)
    group.add(museum)
    const roof = new T.Mesh(new T.ConeGeometry(78, 24, 4), material(0x4f7668))
    roof.rotation.y = Math.PI / 4
    roof.position.set(0, 72, 54)
    group.add(roof)
  } else {
    const body = new T.Mesh(new T.BoxGeometry(128, Math.max(place.height, 20), 86), main)
    body.position.y = Math.max(place.height, 20) / 2 + 8
    group.add(body)
      const roof = new T.Mesh(new T.ConeGeometry(86, 28, 4), material(0x597c70))
    roof.rotation.y = Math.PI / 4
    roof.position.y = Math.max(place.height, 20) + 22
    group.add(roof)
    if (place.id === 'shengjin') {
      const tower = new T.Mesh(new T.CylinderGeometry(20, 30, 90, 8), material(0xd7a45d))
      tower.position.set(0, 62, 0)
      group.add(tower)
    }
  }
  // 模型参数与城市投影同处十米级场景单位，地标实体缩到真实的百米级体量。
  group.traverse(node => {
    if (!node.isMesh) return
    node.scale.multiplyScalar(.06)
    node.position.multiplyScalar(.06)
  })
  const label = labelSprite(place.name, '#2d6657')
  label.position.y = Math.max(place.height * .1, 8) + 14
  group.add(label)
  interactive.push(group)
  return group
}

async function addCity() {
  // 先加载公开 DEM，再创建道路、地形和建筑，保证所有图层共用同一套高程。
  // 网络不可用时回退到 cityHeight 内置的梅岭、河谷和低丘起伏。
  try {
    const elevation = await loadNanchangElevation()
    elevationSample = elevation.sample
  } catch (cause) {
    console.warn('南昌 DEM 暂时不可用，使用程序化高程', cause)
  }
  // 优先使用由 DEM 清洗生成的地形色带，网络或资源缺失时回退到内置纸图。
  try {
    reliefTexture = await new T.TextureLoader().loadAsync('/nanchang/relief.webp')
    reliefTexture.colorSpace = T.SRGBColorSpace
    reliefTexture.anisotropy = 4
  } catch (cause) {
    console.warn('南昌地形色带暂时不可用，使用内置底图', cause)
  }
  try {
    await loadNanchangSurface()
  } catch (cause) {
    console.warn('南昌 DEM 三角网暂时不可用，使用规则网格', cause)
  }
  scene = new T.Scene()
  scene.background = new T.Color(0xeaf3ed)
  scene.fog = new T.Fog(0xeaf3ed, 12500, 26000)
  // The city scene spans more than ten kilometres. A near plane of 0.1 makes
  // the depth buffer lose precision at the overview distance, so terrain,
  // road shoulders and the dense building layer can shimmer as OrbitControls
  // rotates. Keep a small first-person safety margin while reserving depth
  // precision for the actual city scale.
  camera = new T.PerspectiveCamera(38, 1, 5, 26000)
  // 采用斜向市域视角，让赣江、梅岭起伏和城市实体有可见侧面，
  // 避免初始镜头把高德影像看成一张平面图。
  camera.position.set(5400, 3600, 5700)
  renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.toneMapping = T.NoToneMapping
  host.value.append(renderer.domElement)
  orbit = new OrbitControls(camera, renderer.domElement)
  orbit.target.set(0, 132, 0)
  orbit.enableDamping = true
  orbit.dampingFactor = .07
  orbit.maxPolarAngle = Math.PI / 2.02
  orbit.minDistance = 90
  orbit.maxDistance = 22000
  pointer = new PointerLockControls(camera, renderer.domElement)
  pointer.addEventListener('lock', () => { firstPerson.value = true; orbit.enabled = false })
  pointer.addEventListener('unlock', () => { firstPerson.value = false; orbit.enabled = true; setLabelsVisible(true) })
  raycaster = new T.Raycaster()
  const hemi = new T.HemisphereLight(0xf8fff7, 0x557c78, 2.7)
  const sun = new T.DirectionalLight(0xfff0cf, 4.2)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.left = -6000
  sun.shadow.camera.right = 6000
  sun.shadow.camera.top = 6000
  sun.shadow.camera.bottom = -6000
  sun.position.set(-4200, 7200, 2800)
  scene.add(hemi, sun)
  const ground = new T.Mesh(new T.PlaneGeometry(22000, 20000), material(0xe8f1e9, { roughness: 1 }))
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -24
  scene.add(ground)
  // Do not draw a diagnostic ground grid in the production atlas. At the
  // overview angle its 200-unit lines read as frozen horizontal stripes over
  // the terrain while the camera is rotating.
  addCityBase()
  amapRoot = new T.Group()
  scene.add(amapRoot)
  // 高德影像是可选参照层。首屏不请求它，让地形和建筑先完成可见的三维总览，
  // 用户点击“高德”或“卫星”后再加载瓦片。
  roadsRoot = new T.Group()
  for (const road of nanchangRoads) roadsRoot.add(makeRoad(road))
  roadsRoot.add(makeOsmRoadNetwork())
  scene.add(roadsRoot)
  // 公开建筑轮廓由 buildings.js 统一构建，并按视距切换远近 LOD。
  loadNanchangBuildingLayer()
  loadNanchangBlocksLayer()
  landmarkRoot = new T.Group()
  markerRoot = new T.Group()
  for (const place of nanchangPlaces) landmarkRoot.add(makeLandmark(place))
  for (const district of nanchangDistricts) {
    const marker = labelSprite(district.name, '#2d6657')
    marker.scale.set(320, 74, 1)
    marker.position.set(district.x, cityHeight(district.x, district.z) + 28, district.z)
    markerRoot.add(marker)
  }
  for (const road of nanchangRoads) {
    const marker = labelSprite(road.name, '#2e6c5b')
    marker.scale.set(180, 44, 1)
    marker.position.set(road.x, cityHeight(road.x, road.z) + 14, road.z)
    markerRoot.add(marker)
  }
  scene.add(landmarkRoot, markerRoot)
  districtLabels = nanchangDistricts.map(district => {
    const label = document.createElement('span')
    label.textContent = district.name
    label.className = 'nanchang-map-label'
    mapOverlay.value?.append(label)
    return label
  })
  resize()
  loading.value = false
  renderer.domElement.addEventListener('pointerdown', rememberPointer)
  renderer.domElement.addEventListener('pointerup', pickPlace)
  renderer.domElement.addEventListener('pointermove', fallbackLook)
  window.addEventListener('resize', resize)
  window.addEventListener('keydown', keydown)
  animate()
}

function rememberPointer(event) { pointerDown = { x: event.clientX, y: event.clientY } }
function pickPlace(event) {
  if (firstPerson.value || !pointerDown || Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 6) return
  const rect = renderer.domElement.getBoundingClientRect()
  const coords = new T.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1)
  raycaster.setFromCamera(coords, camera)
  const hit = raycaster.intersectObjects(interactive, true)[0]
  if (!hit) return
  let node = hit.object
  while (node && !node.userData.place) node = node.parent
  if (node?.userData.place) selected.value = node.userData.place
}

const keys = new Set()
function keydown(event) {
  if (!firstPerson.value) return
  if (event.code === 'Escape') {
    exitFirstPerson()
    return
  }
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
    keys.add(event.code)
    event.preventDefault()
  }
}
function keyup(event) { keys.delete(event.code) }
function fallbackLook(event) {
  if (!firstPerson.value || pointer?.isLocked) return
  camera.rotation.y -= (event.movementX || 0) * .0022
  camera.rotation.x = T.MathUtils.clamp(camera.rotation.x - (event.movementY || 0) * .0017, -Math.PI / 2.25, Math.PI / 2.25)
}
function animate() {
  if (disposed) return
  raf = requestAnimationFrame(animate)
  const dt = Math.min(.05, clock.getDelta())
  if (firstPerson.value) {
    const speed = 30 * dt
    const previousX = camera.position.x, previousZ = camera.position.z
    if (keys.has('KeyW') || keys.has('ArrowUp')) pointer.moveForward(speed)
    if (keys.has('KeyS') || keys.has('ArrowDown')) pointer.moveForward(-speed)
    if (keys.has('KeyA') || keys.has('ArrowLeft')) pointer.moveRight(-speed)
    if (keys.has('KeyD') || keys.has('ArrowRight')) pointer.moveRight(speed)
    // 建筑层异步到达后仍使用同一套公开轮廓做轻量碰撞，避免第一视角穿入楼体。
    if (buildingLayer?.blocked?.(camera.position.x, camera.position.z, 4) || blocksLayer?.blocked?.(camera.position.x, camera.position.z, 4)) {
      camera.position.x = previousX
      camera.position.z = previousZ
    }
    camera.position.y = cityHeight(camera.position.x, camera.position.z) + 70
    camera.position.x = T.MathUtils.clamp(camera.position.x, -4800, 7000)
    camera.position.z = T.MathUtils.clamp(camera.position.z, -5300, 6100)
  } else {
    orbit.update()
    markerRoot.quaternion.copy(camera.quaternion)
  }
  const overviewLabels = !firstPerson.value && layers.value.labels && camera.position.distanceTo(orbit.target) > 2600
  if (markerRoot) markerRoot.visible = overviewLabels
  if (landmarkRoot) landmarkRoot.traverse(node => { if (node.isSprite) node.visible = overviewLabels })
  if (!overviewLabels) districtLabels.forEach(label => { label.hidden = true })
  // 公开建筑轮廓按视距切换远近 LOD，第一视角隐藏建筑避免遮挡出生点。
  const viewDistance = camera.position.distanceTo(orbit.target)
  if (buildingLayer) {
    buildingLayer.root.visible = layers.value.blocks
    buildingLayer.update(camera.position.x, camera.position.z, viewDistance, firstPerson.value)
  }
  if (blocksLayer) {
    blocksLayer.update(orbit.target.x, orbit.target.z, viewDistance, firstPerson.value)
    if (!layers.value.blocks) blocksLayer.root.visible = false
  }
  updateDistrictLabels()
  renderer.render(scene, camera)
}
const clock = new T.Clock()
function resize() {
  if (!renderer || !host.value) return
  const width = host.value.clientWidth || 1
  const height = host.value.clientHeight || 1
  renderer.setSize(width, height)
  camera.aspect = width / height
  camera.updateProjectionMatrix()
}
function showPlace(place) {
  selected.value = place
  if (!place || firstPerson.value) return
  orbit.target.set(place.x, cityHeight(place.x, place.z) + 16, place.z)
  const direction = new T.Vector3(.86, .62, .86).normalize()
  const viewpoint = new T.Vector3(place.x, cityHeight(place.x, place.z), place.z).addScaledVector(direction, 260)
  viewpoint.y = cityHeight(viewpoint.x, viewpoint.z) + 90
  camera.position.copy(viewpoint)
  orbit.update()
  // 景点近景切到更高分辨率瓦片，避免整市低级别影像在近处被放大。
  if (layers.value.amap) loadAmapBase(amapStyle.value, { center: place, zoom: 14, grid: 5 })
}
function focusRoad(road) {
  selected.value = null
  exitFirstPerson()
  orbit.target.set(road.x, cityHeight(road.x, road.z), road.z)
  const direction = new T.Vector3(.86, .62, .86).normalize()
  const viewpoint = new T.Vector3(road.x, cityHeight(road.x, road.z), road.z).addScaledVector(direction, 360)
  viewpoint.y = cityHeight(viewpoint.x, viewpoint.z) + 110
  camera.position.copy(viewpoint)
  orbit.update()
  if (layers.value.amap) loadAmapBase(amapStyle.value, { center: road, zoom: 14, grid: 5 })
}
function resetView() {
  selected.value = null
  exitFirstPerson()
  orbit.target.set(0, 132, 0)
  camera.position.set(5400, 3600, 5700)
  orbit.update()
  if (layers.value.amap) loadAmapBase(amapStyle.value)
}
function setLabelsVisible(visible) {
  landmarkRoot?.traverse(node => { if (node.isSprite) node.visible = visible })
  if (markerRoot) markerRoot.visible = visible
  districtLabels.forEach(label => { label.hidden = !visible })
}

// 在市域总览上投影区县名称，避免远景只剩下几何体而缺少地图语义。
function updateDistrictLabels() {
  if (!mapOverlay.value || firstPerson.value || !layers.value.labels) return
  const width = host.value?.clientWidth || 1
  const height = host.value?.clientHeight || 1
  const point = new T.Vector3()
  nanchangDistricts.forEach((district, index) => {
    const label = districtLabels[index]
    if (!label) return
    point.set(district.x, cityHeight(district.x, district.z) + 125, district.z).project(camera)
    const visible = point.z > -1 && point.z < 1 && point.x > -1 && point.x < 1 && point.y > -1 && point.y < 1
    label.hidden = !visible
    if (visible) {
      const [offsetX, offsetY] = districtLabelOffsets[district.name] || [0, 0]
      label.style.transform = `translate(${(point.x + 1) * width / 2 + offsetX}px, ${(1 - point.y) * height / 2 + offsetY}px) translate(-50%, -50%)`
    }
  })
}
function toggleLayer(name) {
  layers.value[name] = !layers.value[name]
  if (name === 'base' && baseRoot) baseRoot.visible = layers.value.base
  if (name === 'amap' && amapRoot) {
    amapRoot.visible = layers.value.amap
    if (terrainMesh) terrainMesh.visible = layers.value.base && !layers.value.amap
    if (layers.value.amap && !amapMesh) loadAmapBase()
  }
  if (name === 'roads' && roadsRoot) roadsRoot.visible = layers.value.roads
  if (name === 'blocks') {
    if (buildingLayer) buildingLayer.root.visible = layers.value.blocks
    if (blocksLayer) blocksLayer.root.visible = layers.value.blocks
  }
  if (name === 'landmarks' && landmarkRoot) landmarkRoot.visible = layers.value.landmarks
  if (name === 'labels') setLabelsVisible(layers.value.labels)
}
function setAmapStyle(style) {
  amapStyle.value = style
  layers.value.amap = true
  if (amapRoot) amapRoot.visible = true
  loadAmapBase(style)
}
function enterFirstPerson(place = selected.value || nanchangPlaces[0]) {
  selected.value = place
  orbit.enabled = false
  const grade = cityHeight(place.x, place.z)
  // 从地标底座外侧进入。景点模型的公共底座半径约 108，80 单位的旧出生点
  // 会把相机放进滕王阁、八一广场等底座内部，造成第一视角被模型遮住。
  // 斜向退到 260 单位左右，同时保留略高于地面的观察高度。
  const spawnOffset = 260
  const spawnCandidates = [[spawnOffset, 0], [-spawnOffset, 0], [0, spawnOffset], [0, -spawnOffset], [spawnOffset, spawnOffset], [spawnOffset, -spawnOffset], [-spawnOffset, spawnOffset], [-spawnOffset, -spawnOffset]]
  const spawn = spawnCandidates
    .filter(([dx, dz]) => !buildingLayer?.blocked?.(place.x + dx, place.z + dz, 5) && !blocksLayer?.blocked?.(place.x + dx, place.z + dz, 5))
    .sort(([adx, adz], [bdx, bdz]) => {
      const a = Math.abs(cityHeight(place.x + adx, place.z + adz) - grade)
      const b = Math.abs(cityHeight(place.x + bdx, place.z + bdz) - grade)
      return a - b
    })[0] || spawnCandidates[0]
  const spawnX = place.x + spawn[0]
  const spawnZ = place.z + spawn[1]
  // DEM 为展示级垂向增强，山坡相邻网格可能有几十个场景单位高差。
  // 抬高眼位，避免出生点落在相邻三角面内，同时仍保留第一视角的近地观察感。
  camera.position.set(spawnX, cityHeight(spawnX, spawnZ) + 70, spawnZ)
  camera.lookAt(place.x, grade + 70, place.z)
  // 第一视角优先展示地标和道路，关闭远景建筑层避免泛化楼块挡住步行净空。
  setLabelsVisible(false)
  // 部分内嵌浏览器禁用 Pointer Lock，使用画布鼠标移动作为兼容后备。
  firstPerson.value = true
  try { pointer.lock() } catch { /* 受限容器继续使用鼠标移动后备 */ }
}
function exitFirstPerson() {
  pointer.unlock()
  orbit.enabled = true
  firstPerson.value = false
  setLabelsVisible(true)
}
function toggleFirstPerson() {
  if (firstPerson.value) exitFirstPerson()
  else enterFirstPerson()
}
function openPanorama(place = selected.value, source = panoramaSources[0]) {
  panoramaPlace.value = place || null
  // 已有 360 深链接时直达景点，否则打开南昌景点全景目录。
  panoramaSource.value = source.id === '360map' && place?.panorama360Href
    ? { ...source, href: place.panorama360Href, name: `360 地图 · ${place.name}全景` }
    : source
  panoramaMode.value = true
}
function closePanorama() {
  panoramaMode.value = false
  panoramaPlace.value = null
  panoramaSource.value = panoramaSources[0]
}
function switchCity(city) {
  router.push({ name: city, query: { year: 2026 } })
}
onMounted(() => {
  addCity().catch(e => { console.error(e); error.value = '南昌三维场景加载失败，请刷新重试'; loading.value = false })
  window.addEventListener('keyup', keyup)
})
onBeforeUnmount(() => {
  disposed = true
  cancelAnimationFrame(raf)
  window.removeEventListener('resize', resize)
  window.removeEventListener('keydown', keydown)
  window.removeEventListener('keyup', keyup)
  renderer?.domElement.removeEventListener('pointerdown', rememberPointer)
  renderer?.domElement.removeEventListener('pointerup', pickPlace)
  renderer?.domElement.removeEventListener('pointermove', fallbackLook)
  pointer?.dispose?.()
  orbit?.dispose()
  buildingLayer?.dispose?.()
  blocksLayer?.dispose?.()
  renderer?.dispose()
  renderer?.domElement.remove()
})
</script>

<template>
  <main class="nanchang-map" :class="{ 'is-first-person': firstPerson, 'is-collapsed': collapsed }">
    <div ref="host" class="nanchang-canvas" aria-label="南昌市三维地图，拖动旋转，滚轮缩放"></div>
    <div ref="mapOverlay" class="nanchang-map-overlay" aria-hidden="true"></div>
    <div class="nanchang-header">
      <div class="nanchang-brand"><span class="brand-mark">赣</span><div><h1>南昌三维地图</h1><small>NANCHANG · JIANGXI</small></div></div>
      <nav class="city-switch" aria-label="城市切换">
        <button class="city-switch__active" @click="switchCity('nanchang')">南昌</button>
        <button @click="switchCity('shaoxing')">绍兴</button>
      </nav>
      <div class="nanchang-header__actions"><button @click="toggleFirstPerson">{{ firstPerson ? '退出第一视角' : '第一视角漫游' }}</button><button @click="openPanorama()">实景对照 · 198机位</button><button @click="openPanorama(selected, panoramaSources[1])">360地图全景</button><button @click="resetView">复位</button></div>
    </div>
    <div class="nanchang-summary glass"><b>南昌市域</b><span>10 区县</span><span>{{ nanchangPlaces.length }} 景点</span><span>17 主街</span><span>198 机位</span></div>
    <aside class="nanchang-panel glass" :class="{ folded: collapsed }">
      <button class="panel-fold" @click="collapsed = !collapsed">{{ collapsed ? '展开地点' : '收起面板' }}</button>
      <template v-if="!collapsed">
        <div class="panel-title"><span>城市导览</span><small>主要景点 · 街道 · 第一视角</small></div>
        <div class="layer-tools" aria-label="地图图层">
          <button :class="{ active: layers.base }" @click="toggleLayer('base')">三维地形</button>
          <button :class="{ active: layers.amap }" @click="toggleLayer('amap')">高德</button>
          <button :class="{ active: amapStyle === 6 }" @click="setAmapStyle(6)">卫星</button>
          <button :class="{ active: layers.roads }" @click="toggleLayer('roads')">道路</button>
          <button :class="{ active: layers.blocks }" @click="toggleLayer('blocks')">建筑</button>
          <button :class="{ active: layers.landmarks }" @click="toggleLayer('landmarks')">景点</button>
          <button :class="{ active: layers.labels }" @click="toggleLayer('labels')">标注</button>
        </div>
        <div class="nanchang-search"><input v-model="query" placeholder="搜索景点、街道或地标" aria-label="搜索南昌景点或街道"/><span>{{ filteredPlaces.length + filteredRoads.length }}</span></div>
        <div class="place-list">
          <button v-for="place in filteredPlaces" :key="place.id" :class="{ active: selected?.id === place.id }" @click="showPlace(place)">
            <span class="place-dot" :style="{ background: place.color }"></span><span><b>{{ place.name }}</b><small>{{ place.category }}</small></span><i>›</i>
          </button>
        </div>
        <div class="road-list">
          <span>主要街道</span>
          <button v-for="road in filteredRoads" :key="road.id" @click="focusRoad(road)"><b>{{ road.name }}</b><small>{{ road.area }}</small></button>
        </div>
        <div class="panel-note">三维地形默认使用清洗后的 DEM，高德与卫星是可选参照层。公开建筑轮廓按视距切换，景点可进入第一视角漫游，现场尺寸请以测绘资料为准。</div>
        <div v-if="amapLoading" class="panel-source">正在加载高德市域底图…</div>
        <div v-else-if="amapError" class="panel-source panel-source--error">{{ amapError }}</div>
        <div class="panel-panoramas">
          <span>720°实景参考</span>
          <a v-for="panorama in panoramas" :key="panorama.id" :href="panorama.href" target="_blank" rel="noopener">{{ panorama.name }} <i>↗</i></a>
          <button class="source-open" @click="openPanorama(selected, panoramaSources[1])">打开 360 地图南昌全景</button>
        </div>
      </template>
    </aside>
    <aside v-if="selected" class="nanchang-detail glass">
      <button class="detail-close" @click="selected = null">×</button>
      <small>{{ selected.category }}</small><h2>{{ selected.name }}</h2><p>{{ selected.description }}</p><p class="detail-note">{{ selected.detail }}</p>
      <button class="detail-walk" @click="enterFirstPerson(selected)">从这里进入第一视角</button>
      <button class="detail-pano-mode" @click="openPanorama(selected)">用原始 720 全景对照</button>
      <button class="detail-pano-mode" @click="openPanorama(selected, panoramaSources[1])">用 360 地图全景对照</button>
      <a class="detail-pano" :href="selected.panoramaHref" target="_blank" rel="noopener">打开南昌全景地图 · {{ selected.panoramaCount }} 个机位 ↗</a>
    </aside>
    <div class="nanchang-hud glass"><span class="hud-dot"></span><b>{{ modeText }}</b><small v-if="firstPerson">WASD / 方向键移动 · 鼠标转向 · Esc 退出</small><small v-else>拖动旋转 · 滚轮缩放 · 点击地标查看详情</small></div>
    <div v-if="loading || error" class="nanchang-status glass">{{ error || '正在构建南昌市三维地图…' }}</div>
    <section v-if="panoramaMode" class="pano-overlay" :aria-label="panoramaSource.name">
      <div class="pano-overlay__bar"><strong>{{ panoramaSource.name }} · {{ panoramaPlace?.name || '南昌市域' }}</strong><span>{{ panoramaSource.note }}，保留原始实景播放器</span><button @click="closePanorama">返回三维地图</button></div>
      <iframe :src="panoramaSource.href" :title="panoramaSource.name" allow="fullscreen; gyroscope; accelerometer" loading="lazy"></iframe>
      <a class="pano-overlay__fallback" :href="panoramaSource.href" target="_blank" rel="noopener">若内嵌页面未加载，打开 {{ panoramaSource.name }} ↗</a>
    </section>
    <footer class="nanchang-footer">数据表达为展示级城市模型 · 主要街道与景点按公开地理关系整理 · 参照 <a href="https://map.tianditu.gov.cn/" target="_blank" rel="noopener">天地图</a> · © 高德地图 · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap 贡献者</a></footer>
  </main>
</template>

