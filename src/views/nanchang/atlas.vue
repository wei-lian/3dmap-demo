<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js'
import { city, project, nanchangPlaces, nanchangRoads, nanchangDistricts, panoramas, panoramaSources, verifiedPanoramaScenes } from './places.js'
import { loadAmapTexture } from './amap-tiles.js'
import { osmRoads } from './osm-roads.js'
import { peripheralRoads } from './peripheral-roads.js'
import { createBuildings } from './buildings.js'
import { createDetailedLandmark, DETAILED_LANDMARK_IDS } from './landmarks.js'
import { landmarkObstacles, landmarkGreenExclusion, insideLandmarkObstacles, chooseWalkSpawn } from './landmark-collision.js'
import { createGreenTrees } from './green-trees.js'
import { shadeTerrain, terrainEdge } from './terrain-edge.js'
import { overviewFrame } from './overview-frame.js'
import { createLocalTerrainLayer } from './local-terrain.js'
import { createTerrainSampler } from './terrain-sampler.js'
import { loadNanchangElevation } from '../../../scripts/nanchang/elevation-reader.js'
import boundaryGeo from './nanchang-boundary.json'
import './atlas.scss'

const router = useRouter()
const section = ref('景区')
const layersOpen = ref(false)
const host = ref()
const mapOverlay = ref()
const selected = ref(null)
const hasDetailedModel = computed(() => !!selected.value &&
  (DETAILED_LANDMARK_IDS.includes(selected.value.id) || selected.value.id === 'wangteng-park'))
const query = ref('')
const firstPerson = ref(false)
const referenceScenes = [...new Map(Object.entries(verifiedPanoramaScenes)
  .map(([placeId, scene]) => [scene.href, { ...scene, placeId }])).values()]
// 三维地形作为总览默认底图，高德与卫星图层按需叠加参照。
const amapStyle = ref(7)
const amapLoading = ref(false)
const amapError = ref('')
const collapsed = ref(false)
const loading = ref(true)
const error = ref('')
const modeText = computed(() => firstPerson.value ? '第一视角漫游' : '城市总览')
// 总览突出地形，靠近街区时显示公开建筑轮廓，可在图层中关闭。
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
// 景区缩略图来自本地地形与道路数据，供列表定位使用。
function placePreview(place) {
  return `/nanchang/previews/${place.id}.webp`
}

let renderer, scene, camera, orbit, pointer, raf, raycaster, pointerDown, disposed = false
let landmarkRoot, markerRoot, roadsRoot, baseRoot, waterRoot, amapRoot, amapMesh, terrainMesh
let buildingLayer
let greenTrees
let localTerrain
let elevationSample = null
let terrainSample = null
let reliefTexture = null
let surfaceGeometry = null
let districtLabels = []
let siteLabels = []
let selectedLabel = null
let homeView = true
const districtLabelOffsets = {
  '东湖区': [38, -28], '西湖区': [-48, 26], '青云谱区': [45, 36], '青山湖区': [72, -18],
  '红谷滩区': [-74, -26], '新建区': [-52, -24], '湾里管理局': [-10, -28], '南昌县': [-18, 22],
  '安义县': [0, -22], '进贤县': [0, 20]
}
const interactive = []
const landmarkCollisionBoxes = []
const landmarkGreenExclusions = []
const walkSky = new T.Color(0xbcdce5)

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
  return terrainSample?.(x, z) ?? rawCityHeight(x, z)
}

function rawCityHeight(x, z) {
  const riverCut = 3.6 * Math.exp(-((x + 820) ** 2) / (2 * 280 ** 2))
  const meiling = 68 * Math.exp(-(((x + 1850) / 1150) ** 2 + ((z + 850) / 760) ** 2) / 2)
  const northHills = 22 * Math.exp(-(((x - 780) / 1500) ** 2 + ((z + 2050) / 1200) ** 2) / 2)
  const southRidges = 10 * Math.exp(-(((x - 1650) / 1400) ** 2 + ((z - 1950) / 1000) ** 2) / 2)
  const undulation = 1.2 * Math.sin(x * .0021) * Math.cos(z * .0017) + .6 * Math.sin((x + z) * .003)
  const procedural = 1.8 + meiling + northHills + southRidges + undulation - riverCut
  // AWS Terrarium 高程按南昌局部投影采样。水平和垂直均为每单位 10 米，
  // 让第一视角中的远山保持真实的地平线角度。
  const lon = city.center.lon + x / 9670
  const lat = city.center.lat - z / 11085
  const dem = elevationSample?.(lon, lat)
  if (Number.isFinite(dem)) {
    const height = Math.max(0, dem)
    return .4 + height * .1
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
  const geometry = shadeTerrain(surfaceGeometry || makeTerrainSurface())
  terrainSample = createTerrainSampler(geometry, surfaceGeometry ? 20 : 128)
  // Cartographic color is independent of the bright scene lights used for
  // buildings. The vertex shading still follows the real terrain normals.
  const terrain = new T.Mesh(geometry, new T.MeshBasicMaterial({
    map: reliefTexture || makeMapTexture(), vertexColors: true, side: T.DoubleSide
  }))
  terrainMesh = terrain
  // 近景道路与水系直接绘制在地形材质上，避免悬浮图层遮挡地面。
  localTerrain = createLocalTerrainLayer()
  localTerrain.attach(terrain.material)
  localTerrain.load()
  baseRoot.add(terrain, terrainEdge(geometry))
  scene.add(baseRoot)
  // The overview already paints the actual waterways onto the relief. Avoid
  // the old illustrative rectangles and river polygons floating over it.
  waterRoot = new T.Group()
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
  // The park entry shares the pavilion location and does not need a second copy.
  const detail = place.id === 'wangteng-park' ? null : createDetailedLandmark(place.id)
  if (detail) {
    // Local models are authored in metres. The city uses one unit per 10 m.
    const scale = place.id === 'bayi-museum' ? .1 : place.id === 'shengjin' ? .025 : .036
    detail.scale.setScalar(scale)
    group.add(detail)
    landmarkCollisionBoxes.push(...landmarkObstacles(group, group.position.y))
    const front = place.id === 'tengwang' ? 'east' : ['bayi-museum', 'nanchang-star'].includes(place.id) ? 'south' : 'none'
    const exclusion = landmarkGreenExclusion(group, front)
    if (exclusion) landmarkGreenExclusions.push(exclusion)
    interactive.push(group)
  }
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
    reliefTexture = await new T.TextureLoader().loadAsync('/nanchang/overview.webp')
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
  // Transparent background lets the map sit on the same paper as its controls.
  scene.background = null
  // The city scene spans more than ten kilometres. A near plane of 0.1 makes
  // the depth buffer lose precision at the overview distance, so terrain,
  // road shoulders and the dense building layer can shimmer as OrbitControls
  // rotates. Keep a small first-person safety margin while reserving depth
  // precision for the actual city scale.
  camera = new T.PerspectiveCamera(38, 1, 5, 80000)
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
  orbit.maxPolarAngle = 1.27
  orbit.minDistance = 90
  orbit.maxDistance = 60000
  orbit.addEventListener('start', () => { homeView = false })
  pointer = new PointerLockControls(camera, renderer.domElement)
  pointer.addEventListener('lock', () => {
    if (!firstPerson.value) { pointer.unlock(); return }
    orbit.enabled = false
  })
  pointer.addEventListener('unlock', () => {
    if (!firstPerson.value) return
    firstPerson.value = false
    orbit.enabled = true
    setLabelsVisible(layers.value.labels)
    if (selected.value) showPlace(selected.value)
  })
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
  addCityBase()
  greenTrees = createGreenTrees(cityHeight)
  scene.add(greenTrees.root)
  greenTrees.load()
  amapRoot = new T.Group()
  scene.add(amapRoot)
  // 高德影像是可选参照层。首屏不请求它，让地形和建筑先完成可见的三维总览，
  // 用户点击“高德”或“卫星”后再加载瓦片。
  roadsRoot = new T.Group()
  roadsRoot.add(makeOsmRoadNetwork())
  scene.add(roadsRoot)
  // 公开建筑轮廓由 buildings.js 统一构建，并按视距切换远近 LOD。
  loadNanchangBuildingLayer()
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
  const overviewSites = ['tengwang', 'shengjin', 'autumn-water', 'meiling', 'nanchang-star', 'jiangxi-museum']
  siteLabels = overviewSites.map(id => {
    const place = nanchangPlaces.find(item => item.id === id)
    const label = document.createElement('button')
    label.className = 'nanchang-site-label'
    label.textContent = place.name
    label.addEventListener('click', () => showPlace(place))
    mapOverlay.value?.append(label)
    return { place, label }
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
    const speed = .18 * dt
    const previousX = camera.position.x, previousZ = camera.position.z
    if (keys.has('KeyW') || keys.has('ArrowUp')) pointer.moveForward(speed)
    if (keys.has('KeyS') || keys.has('ArrowDown')) pointer.moveForward(-speed)
    if (keys.has('KeyA') || keys.has('ArrowLeft')) pointer.moveRight(-speed)
    if (keys.has('KeyD') || keys.has('ArrowRight')) pointer.moveRight(speed)
    // 建筑层异步到达后仍使用同一套公开轮廓做轻量碰撞，避免第一视角穿入楼体。
    if (buildingLayer?.blocked?.(camera.position.x, camera.position.z, .02)
      || insideLandmarkObstacles(landmarkCollisionBoxes, camera.position.x, camera.position.z)) {
      camera.position.x = previousX
      camera.position.z = previousZ
    }
    camera.position.y = cityHeight(camera.position.x, camera.position.z) + .17
    camera.position.x = T.MathUtils.clamp(camera.position.x, -4800, 7000)
    camera.position.z = T.MathUtils.clamp(camera.position.z, -5300, 6100)
  } else {
    orbit.update()
    markerRoot.quaternion.copy(camera.quaternion)
  }
  const overviewLabels = !firstPerson.value && layers.value.labels && camera.position.distanceTo(orbit.target) > 2600
  if (markerRoot) markerRoot.visible = false
  if (landmarkRoot) {
    landmarkRoot.visible = layers.value.landmarks && camera.position.distanceTo(orbit.target) < 1800
    landmarkRoot.traverse(node => { if (node.isSprite) node.visible = false })
  }
  if (!overviewLabels) districtLabels.forEach(label => { label.hidden = true })
  // 总览隐藏建筑，街区和漫游显示公开轮廓并按网格裁剪。
  const viewDistance = camera.position.distanceTo(orbit.target)
  if (greenTrees) {
    greenTrees.root.visible = layers.value.base && !layers.value.amap
    if (greenTrees.root.visible) greenTrees.update(
      firstPerson.value ? camera.position.x : orbit.target.x,
      firstPerson.value ? camera.position.z : orbit.target.z,
      firstPerson.value ? 0 : viewDistance,
      landmarkGreenExclusions
    )
  }
  const detailActive = localTerrain?.update(
    firstPerson.value ? camera.position.x : orbit.target.x,
    firstPerson.value ? camera.position.z : orbit.target.z,
    layers.value.base && !layers.value.amap ? (firstPerson.value ? 20 : viewDistance) : Infinity,
    layers.value.roads
  )
  if (roadsRoot) roadsRoot.visible = !detailActive && layers.value.roads && (firstPerson.value || viewDistance < 2200)
  const near = firstPerson.value ? .015 : Math.max(.015, Math.min(5, viewDistance * .00055))
  if (camera.near !== near) { camera.near = near; camera.updateProjectionMatrix() }
  if (buildingLayer) {
    buildingLayer.update(camera.position.x, camera.position.z, viewDistance, firstPerson.value)
    buildingLayer.root.visible = layers.value.blocks && (firstPerson.value || viewDistance < 950)
  }
  updateDistrictLabels()
  scene.background = firstPerson.value ? walkSky : null
  renderer.render(scene, camera)
}
const clock = new T.Clock()
function resize() {
  if (!renderer || !host.value) return
  const width = host.value.clientWidth || 1
  const height = host.value.clientHeight || 1
  renderer.setSize(width, height)
  const inset = !firstPerson.value && !collapsed.value && width > 820 && height > 535 ? 340 : 0
  camera.setViewOffset(width, height, -inset / 2, 28, width, height)
  camera.updateProjectionMatrix()
  if (homeView) frameCity(width, height, inset)
}
function frameCity(width, height, inset) {
  const geometry = terrainMesh?.geometry
  if (!geometry || !orbit) return
  geometry.computeBoundingBox()
  const { target, position } = overviewFrame(geometry.boundingBox, width, height, inset, camera.fov, geometry.getAttribute('position'))
  orbit.target.copy(target)
  camera.position.copy(position)
  orbit.update()
}
watch(collapsed, () => resize())
watch(firstPerson, () => resize())
function showPlace(place) {
  homeView = false
  selected.value = place
  if (!place || firstPerson.value) return
  orbit.target.set(place.x, cityHeight(place.x, place.z) + 2, place.z)
  const direction = new T.Vector3(.86, .62, .86).normalize()
  const viewpoint = new T.Vector3(place.x, cityHeight(place.x, place.z), place.z).addScaledVector(direction, 42)
  viewpoint.y = cityHeight(viewpoint.x, viewpoint.z) + 24
  camera.position.copy(viewpoint)
  orbit.update()
  // 景点近景切到更高分辨率瓦片，避免整市低级别影像在近处被放大。
  if (layers.value.amap) loadAmapBase(amapStyle.value, { center: place, zoom: 14, grid: 5 })
}
function focusRoad(road) {
  homeView = false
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
  if (selectedLabel) selectedLabel.hidden = true
  exitFirstPerson()
  homeView = true
  resize()
  if (layers.value.amap) loadAmapBase(amapStyle.value)
}
function setLabelsVisible(visible) {
  landmarkRoot?.traverse(node => { if (node.isSprite) node.visible = visible })
  if (markerRoot) markerRoot.visible = visible
  districtLabels.forEach(label => { label.hidden = !visible })
  if (!visible && selectedLabel) selectedLabel.hidden = true
}

// Keep one selected-place label for close views where the model itself is small or absent.
function ensureSelectedLabel(place) {
  if (!mapOverlay.value || !place) return
  if (!selectedLabel) {
    const label = document.createElement('span')
    label.className = 'nanchang-site-label nanchang-site-label--selected'
    mapOverlay.value.append(label)
    selectedLabel = label
  }
  selectedLabel.textContent = place.name
  selectedLabel.hidden = true
}
watch(selected, place => {
  if (place) ensureSelectedLabel(place)
  else if (selectedLabel) selectedLabel.hidden = true
})

// 在市域总览上投影区县名称，避免远景只剩下几何体而缺少地图语义。
function updateDistrictLabels() {
  if (!mapOverlay.value) return
  const visible = !firstPerson.value && layers.value.labels && camera.position.distanceTo(orbit.target) > 2600
  const closeVisible = !firstPerson.value && layers.value.labels && camera.position.distanceTo(orbit.target) <= 2600
  const width = host.value?.clientWidth || 1
  const height = host.value?.clientHeight || 1
  const left = !collapsed.value && width > 820 && height > 535 ? 330 : 0
  const point = new T.Vector3()
  if (selectedLabel && selected.value && closeVisible) {
    const labelHeight = ['tengwang', 'shengjin'].includes(selected.value.id) ? 5 : 1.5
    point.set(selected.value.x, cityHeight(selected.value.x, selected.value.z) + labelHeight, selected.value.z).project(camera)
    if (point.z > -1 && point.z < 1 && point.x > -1 && point.x < 1 && point.y > -1 && point.y < 1) {
      const x = (point.x + 1) * width / 2
      const y = (1 - point.y) * height / 2 - 12
      selectedLabel.hidden = x <= left + 8 || x >= width - 8 || y <= 62 || y >= height - 72
      selectedLabel.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`
    } else selectedLabel.hidden = true
  } else if (selectedLabel) selectedLabel.hidden = true
  if (!visible) {
    districtLabels.forEach(label => { label.hidden = true })
    siteLabels.forEach(({ label }) => { label.hidden = true })
    return
  }
  const occupied = []
  function placeLabel(label, x, y, w, h) {
    const box = [x - w / 2, y - h / 2, x + w / 2, y + h / 2]
    const fits = box[0] > left + 8 && box[2] < width - 8 && box[1] > 62 && box[3] < height - 72
      && !occupied.some(b => box[0] < b[2] + 5 && box[2] > b[0] - 5 && box[1] < b[3] + 5 && box[3] > b[1] - 5)
    label.hidden = !fits
    if (fits) {
      occupied.push(box)
      label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`
    }
  }
  for (const { place, label } of siteLabels) {
    point.set(place.x, cityHeight(place.x, place.z) + 30, place.z).project(camera)
    if (point.z <= -1 || point.z >= 1) { label.hidden = true; continue }
    placeLabel(label, (point.x + 1) * width / 2, (1 - point.y) * height / 2 - 15, place.name.length * 13 + 24, 27)
  }
  nanchangDistricts.forEach((district, index) => {
    const label = districtLabels[index]
    if (!label) return
    point.set(district.x, cityHeight(district.x, district.z) + 125, district.z).project(camera)
    if (point.z > -1 && point.z < 1 && point.x > -1 && point.x < 1 && point.y > -1 && point.y < 1) {
      const [offsetX, offsetY] = districtLabelOffsets[district.name] || [0, 0]
      placeLabel(label, (point.x + 1) * width / 2 + offsetX, (1 - point.y) * height / 2 + offsetY, district.name.length * 16 + 8, 22)
    } else label.hidden = true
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
  homeView = false
  selected.value = place
  layersOpen.value = false
  orbit.enabled = false
  const grade = cityHeight(place.x, place.z)
  // The map uses one scene unit per 10 metres. Start outside the landmark
  // and keep the eye at a human height above the local ground.
  const radii = place.id === 'bayi-museum' ? [8, 12, 16, 20, 25]
    : place.id === 'nanchang-star' ? [30, 36, 42, 50]
    : ['tengwang', 'shengjin', 'bayi-square', 'wangteng-park'].includes(place.id) ? [18, 22, 25, 30] : [8, 12, 18, 25]
  // 展馆与摩天轮从正面起步，其余地标优先从东侧接近。
  const frontAngle = ['bayi-museum', 'nanchang-star'].includes(place.id) ? Math.PI / 2 : 0
  const angles = [0, 1, -1, 2, -2, 3, -3, 4]
  const spawnCandidates = angles.flatMap(i => radii.map(radius => {
    const angle = frontAngle + i * Math.PI / 4
    return [Math.cos(angle) * radius, Math.sin(angle) * radius]
  }))
  const modeled = ['tengwang', 'wangteng-park', 'shengjin', 'bayi-square', 'bayi-museum', 'nanchang-star'].includes(place.id)
  const spawn = chooseWalkSpawn(place.x, place.z, spawnCandidates,
    (x, z, margin) => !!buildingLayer?.blocked?.(x, z, margin), landmarkCollisionBoxes, modeled)
  const spawnX = place.x + spawn[0], spawnZ = place.z + spawn[1]
  camera.position.set(spawnX, cityHeight(spawnX, spawnZ) + .17, spawnZ)
  camera.lookAt(place.x, grade + (place.id === 'nanchang-star' ? 8 : place.id === 'bayi-museum' ? 1.1 : radii[0] === 18 ? 2 : .7), place.z)
  setLabelsVisible(false)
  // 部分内嵌浏览器禁用 Pointer Lock，使用画布鼠标移动作为兼容后备。
  firstPerson.value = true
  // 原生接口可能返回拒绝的 Promise，受限容器继续使用画布鼠标移动。
  try {
    const request = renderer.domElement.requestPointerLock?.()
    request?.catch?.(() => {})
  } catch { /* 受限容器继续使用鼠标移动后备 */ }
}
function exitFirstPerson() {
  const wasWalking = firstPerson.value
  firstPerson.value = false
  if (document.pointerLockElement === renderer?.domElement) pointer?.unlock()
  if (orbit) orbit.enabled = true
  setLabelsVisible(layers.value.labels)
  if (wasWalking && selected.value) showPlace(selected.value)
}
function toggleFirstPerson() {
  if (firstPerson.value) exitFirstPerson()
  else enterFirstPerson()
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
  greenTrees?.dispose()
  localTerrain?.dispose()
  renderer?.dispose()
  renderer?.domElement.remove()
})
</script>

<template>
  <main class="nanchang-map" :class="{ 'is-first-person': firstPerson, 'is-collapsed': collapsed }">
    <div ref="host" class="nanchang-canvas" aria-label="南昌市三维地图，拖动旋转，滚轮缩放"></div>
    <div ref="mapOverlay" class="nanchang-map-overlay"></div>
    <div class="nanchang-header">
      <div class="nanchang-header__actions"><button @click="toggleFirstPerson">{{ firstPerson ? '退出第一视角' : '第一视角漫游' }}</button><button v-if="!firstPerson" :aria-expanded="layersOpen" @click="layersOpen = !layersOpen">图层</button><button @click="resetView">复位</button></div>
    </div>
    <aside v-if="layersOpen" class="atlas-layer-pop glass" aria-label="地图图层">
      <div class="atlas-layer-heading"><b>地图图层</b><button aria-label="关闭图层" @click="layersOpen = false">×</button></div>
      <div class="layer-tools">
        <button :class="{ active: layers.base }" @click="toggleLayer('base')">三维地形</button>
        <button :class="{ active: layers.amap && amapStyle === 7 }" @click="toggleLayer('amap')">高德</button>
        <button :class="{ active: layers.amap && amapStyle === 6 }" @click="setAmapStyle(6)">卫星</button>
        <button :class="{ active: layers.roads }" @click="toggleLayer('roads')">道路</button>
        <button :class="{ active: layers.blocks }" @click="toggleLayer('blocks')">建筑</button>
        <button :class="{ active: layers.landmarks }" @click="toggleLayer('landmarks')">景点</button>
        <button :class="{ active: layers.labels }" @click="toggleLayer('labels')">标注</button>
      </div>
      <small v-if="amapLoading">正在加载高德市域底图…</small>
      <small v-else-if="amapError">{{ amapError }}</small>
      <small v-else>高德与卫星为可选参考底图。</small>
    </aside>
    <aside v-if="!firstPerson" class="nanchang-panel glass" :class="{ folded: collapsed }">
      <button v-if="collapsed" class="panel-fold" @click="collapsed = false">展开南昌三维地图</button>
      <template v-if="!collapsed">
        <header class="atlas-side-brand">
          <div class="nanchang-brand"><span class="brand-mark">赣</span><div><h1>南昌三维地图</h1><small>NANCHANG · JIANGXI</small></div></div>
          <button class="atlas-side-fold" aria-label="收起导览" @click="collapsed = true">‹</button>
        </header>
        <nav class="city-switch" aria-label="城市切换">
          <button class="city-switch__active" @click="switchCity('nanchang')">南昌</button>
          <button @click="switchCity('shaoxing')">绍兴</button>
        </nav>
        <div class="nanchang-search"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg><input v-model="query" placeholder="搜索景点、街道或地标" aria-label="搜索南昌景点或街道"/></div>
        <nav v-if="!query" class="atlas-side-tabs" aria-label="导览分类">
          <button v-for="t in ['景区','街道','实景全景']" :key="t" :aria-pressed="section === t" @click="section = t">{{ t }}<span v-if="t === '景区'">{{ nanchangPlaces.length }}</span></button>
        </nav>
        <div v-if="query || section === '景区'" class="place-list" aria-label="景区列表，缩略图为地形地图预览">
          <button v-for="place in filteredPlaces" :key="place.id" :class="{ active: selected?.id === place.id }" @click="showPlace(place)">
            <img class="place-preview" :src="placePreview(place)" alt="" loading="lazy" decoding="async" />
            <span class="place-copy"><b>{{ place.name }}</b><small>{{ place.area }}</small></span><i aria-hidden="true">›</i>
          </button>
          <p v-if="!filteredPlaces.length" class="atlas-empty">未找到景区</p>
        </div>
        <div v-if="query || section === '街道'" class="road-list">
          <button v-for="road in filteredRoads" :key="road.id" @click="focusRoad(road)"><span><b>{{ road.name }}</b><small>{{ road.area }}</small></span><i>›</i></button>
          <p v-if="!filteredRoads.length" class="atlas-empty">未找到街道</p>
        </div>
        <div v-if="!query && section === '实景全景'" class="panel-panoramas">
          <span>景点全景</span>
          <p>缩略图为地图模型预览，点击打开站外全景。</p>
          <div class="panorama-cards">
            <a v-for="scene in referenceScenes" :key="scene.href" class="panorama-card" :href="scene.href" target="_blank" rel="noopener">
              <img :src="`/nanchang/previews/${scene.placeId}.webp`" alt="" loading="lazy" />
              <b>{{ scene.name }} <i>↗</i></b>
            </a>
          </div>
          <a v-for="panorama in panoramas" :key="panorama.id" class="panorama-source" :href="panorama.href" target="_blank" rel="noopener">{{ panorama.name }} <i>↗</i></a>
          <a class="panorama-source" :href="panoramaSources[1].href" target="_blank" rel="noopener">360 地图南昌景点目录 <i>↗</i></a>
        </div>
      </template>
    </aside>
    <aside v-if="selected && !firstPerson" class="nanchang-detail glass">
      <button class="detail-close" @click="selected = null">×</button>
      <small>{{ selected.category }}</small><h2>{{ selected.name }}</h2><p>{{ selected.description }}</p>
      <p class="detail-note">{{ hasDetailedModel ? selected.detail : '当前显示地形与可用的公开建筑轮廓，此景点尚未制作独立细化模型。' }}</p>
      <button class="detail-walk" @click="enterFirstPerson(selected)">从这里进入第一视角</button>
      <a class="detail-pano-mode" :href="selected.panorama360Href" target="_blank" rel="noopener">{{ selected.panorama360SceneName }} ↗</a>
      <a class="detail-pano-mode" :href="selected.panoramaHref" target="_blank" rel="noopener">打开 720 云南昌航拍全景 ↗</a>
      <p class="detail-note">全景由外部站点提供，部分场景可能需要付费。</p>
      <a v-if="selected.panorama360DirectoryHref !== panoramaSources[1].href" class="detail-pano" :href="selected.panorama360DirectoryHref" target="_blank" rel="noopener">查看 360 地图目录条目 ↗</a>
    </aside>
    <div class="nanchang-hud glass"><span class="hud-dot"></span><b>{{ modeText }}</b><small v-if="firstPerson">WASD / 方向键移动 · 鼠标转向 · Esc 退出</small><small v-else>拖动旋转 · 滚轮缩放 · 点击地标查看详情</small></div>
    <div v-if="loading || error" class="nanchang-status glass">{{ error || '正在构建南昌市三维地图…' }}</div>
    <footer class="nanchang-footer">列表缩略图为地形地图预览 · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap 贡献者</a> · <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">地形高程数据</a></footer>
  </main>
</template>

