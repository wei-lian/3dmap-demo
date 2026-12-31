<script setup>
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowLeft, ArrowUpRight, Focus, Footprints, Layers, Moon, Sun } from 'lucide-vue-next'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { city, project, nanchangPlaces, nanchangRoads, nanchangDistricts } from './places.js'
import { scenicStopsFor } from './scenic-stops.js'
import { clipCityUnderStreet, createStreetWindow } from './street-window.js'
import { activityOnPaths } from '../city-life/site-activity.js'
import { loadAmapTexture } from './amap-tiles.js'
import { osmRoads } from './osm-roads.js'
import { peripheralRoads } from './peripheral-roads.js'
import { createBuildings, LANDMARK_BOUNDS } from './buildings.js'
import { createBlocks } from './blocks.js'
import { createDetailedLandmark, DETAILED_LANDMARK_IDS } from './landmarks.js'
import { TENGWANG_MODEL_SCALE } from './landmark-footprints.js'
import { clipTengwangRoads, clipAdditionalLandmarkRoads } from './landmark-road-mask.js'
import { landmarkObstacles, landmarkGreenExclusion, insideLandmarkObstacles, chooseWalkSpawn } from './landmark-collision.js'
import { createGreenTrees } from './green-trees.js'
import { createNanchangParkLayer, startParkLayout } from './park-layer.js'
import { shadeTerrain, terrainEdge } from './terrain-edge.js'
import { overviewFrame } from './overview-frame.js'
import { createLocalTerrainLayer } from './local-terrain.js'
import { createTerrainSampler } from './terrain-sampler.js'
import { loadNanchangElevation } from '../../../scripts/nanchang/elevation-reader.js'
import { createNanchangWalk } from './walk.js'
import { createWalkSurface, nearestWalkStreet } from './walk-surface.js'
import AtlasControls from './atlas-controls.vue'
import WalkHud from './walk-hud.vue'
import { createRoadLabels } from './road-labels.js'
import { selectedLook, personFor } from '../campus/people/roster.js'
import { portrait } from '../campus/people/sources.js'
import boundaryGeo from './nanchang-boundary.json'
import './atlas.scss'

const router = useRouter()
const section = ref('景区')
const layersOpen = ref(false)
const host = ref()
const mapOverlay = ref()
const selected = ref(null)
const activeScenicStop = shallowRef(null)
const selectedScenicStops = computed(() => scenicStopsFor(selected.value))
const walkNotice = ref('')
const hasDetailedModel = computed(() => !!selected.value &&
  (DETAILED_LANDMARK_IDS.includes(selected.value.id) || selected.value.id === 'wangteng-park'))
const query = ref('')
const firstPerson = ref(false)
const walkState = ref(null)
const CharacterStudio = defineAsyncComponent(() => import('../campus/people/character-studio.vue'))
const walkLook = ref(selectedLook())
const choosing = ref(false)
const walkHud = ref()
const day = ref(true)
const activeDistrict = ref('')
const focusedRoad = ref(null)
const panning = ref(false)
const cameraMode = ref('')
const playing = ref(true)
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
// 搜索复用地图上的公开道路中心线，定位点落在对应路段上。
const searchableRoads = shallowRef([...nanchangRoads])
function indexSurfaceRoads(names) {
  const roads = new Map()
  for (const [name, kind, path] of names || []) {
    if (!name || /隧道|铁路/.test(name) || kind > 7 || path.length < 4) continue
    let length = 0
    for (let i = 2; i + 1 < path.length; i += 2) length += Math.hypot(path[i] - path[i - 2], path[i + 1] - path[i - 1])
    if (length <= (roads.get(name)?.length || 0)) continue
    const i = Math.max(0, Math.floor((path.length - 2) / 4) * 2)
    roads.set(name, { id: `surface-${name}`, name, area: '公开道路中心线',
      x: (path[i] + path[i + 2]) * .05, z: (path[i + 1] + path[i + 3]) * .05, length })
  }
  for (const road of nanchangRoads) if (!roads.has(road.name) && !/隧道/.test(road.name)) roads.set(road.name, road)
  searchableRoads.value = [...roads.values()]
}
const filteredRoads = computed(() => {
  const q = query.value.trim()
  const list = q ? searchableRoads.value.filter(road => `${road.name}${road.area}`.includes(q)).slice(0, 60) : nanchangRoads.slice(0, 8)
  return list
})
// 景区缩略图来自本地地形与道路数据，供列表定位使用。
function placePreview(place) {
  return `/nanchang/previews/${place.id}.webp`
}

let renderer, scene, camera, orbit, walkController, raf, raycaster, pointerDown, hemi, sun, disposed = false
let landmarkRoot, roadsRoot, baseRoot, waterRoot, amapRoot, amapMesh, terrainMesh
let buildingLayer
let blockLayer
let streetWindow
let scenicActivity
let cityDataPromise, walkSurface
let greenTrees
let greenTreesReady, parkLayer, parkLayoutJob, footprintPromise, blockDataPromise
let localTerrain
let elevationSample = null
let terrainSample = null
let reliefTexture = null
let surfaceGeometry = null
let districtLabels = []
let siteLabels = []
let selectedLabel = null
let tourTimer = null
let orbitSpin = false
let roadLabels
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
const nightSky = new T.Color(0x263954)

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
      loadNanchangFootprints(),
      loadCityData()
    ])
    if (disposed || !scene) return
    buildingLayer = createBuildings(rows, cityData, cityHeight, nanchangPlaces)
    if (streetWindow) clipCityUnderStreet(buildingLayer.root, streetWindow.uniform)
    buildingLayer.root.visible = layers.value.blocks
    scene.add(buildingLayer.root)
  } catch (cause) {
    console.warn('南昌矢量建筑暂时不可用', cause)
  }
}

function loadNanchangFootprints() {
  if (!footprintPromise) footprintPromise = fetch('/nanchang/buildings.json').then(response => {
    if (!response.ok) throw new Error(`南昌建筑数据 ${response.status}`)
    return response.json()
  }).catch(error => { footprintPromise = null; throw error })
  return footprintPromise
}

function loadNanchangBlockData() {
  if (!blockDataPromise) blockDataPromise = fetch('/nanchang/blocks.bin').then(response => {
    if (!response.ok) throw new Error(`南昌街坊数据 ${response.status}`)
    return response.arrayBuffer()
  }).catch(error => { blockDataPromise = null; throw error })
  return blockDataPromise
}

function loadCityData() {
  if (!cityDataPromise) cityDataPromise = fetch('/nanchang/city.json').then(response => {
    if (!response.ok) throw new Error(`南昌市域数据 ${response.status}`)
    return response.json()
  }).then(data => {
    if (!disposed) {
      walkSurface = createWalkSurface(data)
      roadLabels?.setSurfaceNames(data.names)
      indexSurfaceRoads(data.names)
    }
    return data
  }).catch(cause => { cityDataPromise = null; throw cause })
  return cityDataPromise
}

// 示意街坊单独加载，失败时仍保留公开建筑轮廓。
async function loadNanchangBlocks() {
  try {
    const buffer = await loadNanchangBlockData()
    if (disposed || !scene) return
    blockLayer = createBlocks(buffer, cityHeight, nanchangPlaces)
    blockLayer.setKit(greenTrees?.getKit())
    greenTreesReady?.then(() => { if (!disposed) blockLayer?.setKit(greenTrees?.getKit()) })
    if (streetWindow) clipCityUnderStreet({ traverse: visit => {
      blockLayer.root.traverse(visit)
      for (const material of blockLayer.materials || []) visit({ material })
    } }, streetWindow.uniform)
    blockLayer.root.visible = false
    scene.add(blockLayer.root)
  } catch (cause) {
    console.warn('南昌示意街坊暂时不可用', cause)
  }
}

async function loadNanchangParkLayer() {
  try {
    const [cityData, buildings, blocks, areas] = await Promise.all([
      loadCityData(), loadNanchangFootprints(), loadNanchangBlockData(),
      fetch('/nanchang/green-areas.json').then(response => {
        if (!response.ok) throw new Error(`南昌绿地数据 ${response.status}`)
        return response.json()
      }), greenTreesReady
    ])
    if (disposed || !scene) return
    const reservations = nanchangPlaces.filter(p => LANDMARK_BOUNDS[p.id]).map(p => {
      const [hx, hz] = LANDMARK_BOUNDS[p.id]
      return [(p.x-hx)*10, (p.z-hz)*10, (p.x+hx)*10, (p.z+hz)*10]
    })
    parkLayoutJob = startParkLayout({ cityData, buildings, blocks, areas, reservations })
    const placements = await parkLayoutJob.promise
    parkLayoutJob = null
    if (disposed || !scene) return
    parkLayer = createNanchangParkLayer(placements, cityHeight, greenTrees?.getKit(), greenTrees?.hasTreeNear)
    if (streetWindow) clipCityUnderStreet(parkLayer.root, streetWindow.uniform)
    parkLayer.root.visible = false
    scene.add(parkLayer.root)
  } catch (cause) {
    parkLayoutJob = null
    if (!disposed) console.warn('南昌公园设施暂不可用', cause)
  }
}

// OSM 中心线补足市域道路骨架。主街保留现有展示样式，中心线用于把城市边界内的
// 真实弯道、立交和外围连接道路补到总览层，几何仍属于公开参考数据。
function makeSurfaceRoadNetwork(data) {
  const groups = new Map([
    [1, { positions: [], indices: [], color: 0xd38e75, width: 2.4 }],
    [2, { positions: [], indices: [], color: 0xe0ad88, width: 1.6 }],
    [3, { positions: [], indices: [], color: 0xe8c59b, width: 1.1 }],
    [4, { positions: [], indices: [], color: 0xd8c8a8, width: .7 }]
  ])
  // The compiled surface network excludes tunnels and underground layers.
  for (const [kind, path] of data.roads || []) {
    if (kind === 8) continue
    const rank = kind <= 2 ? 1 : kind === 3 ? 2 : kind === 4 ? 3 : 4
    const target = groups.get(rank)
    if (!target) continue
    for (let i = 2; i + 1 < path.length; i += 2) {
      const ax = path[i - 2] * .1, az = path[i - 1] * .1, bx = path[i] * .1, bz = path[i + 1] * .1
      const dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz)
      if (length < .1) continue
      const nx = -dz / length * target.width / 2, nz = dx / length * target.width / 2
      const yA = cityHeight(ax, az) + .025, yB = cityHeight(bx, bz) + .025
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
    const mesh = new T.Mesh(geometry, material(group.color, { roughness: .9, transparent: true, opacity: .84,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }))
    mesh.receiveShadow = true
    root.add(mesh)
  }
  return clipAdditionalLandmarkRoads(clipTengwangRoads(root, { sceneUnits: true }))
}

function makeLandmark(place) {
  const group = new T.Group()
  group.position.set(place.x, cityHeight(place.x, place.z), place.z)
  group.userData.place = place
  // The park entry shares the pavilion location and does not need a second copy.
  const detail = place.id === 'wangteng-park' ? null : createDetailedLandmark(place.id)
  if (detail) {
    // Local models are authored in metres. The city uses one unit per 10 m.
    const scale = ['bayi-museum', 'jiangxi-museum', 'wanshougong'].includes(place.id) ? .1 : place.id === 'shengjin' ? .025 : TENGWANG_MODEL_SCALE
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
  if (disposed || !host.value) return
  scene = new T.Scene()
  streetWindow = createStreetWindow(scene, cityHeight, loadCityData)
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
  orbit.minDistance = 1.5
  orbit.maxDistance = 60000
  orbit.addEventListener('start', () => { homeView = false; stopCameraMotion(); activeDistrict.value = '' })
  raycaster = new T.Raycaster()
  hemi = new T.HemisphereLight(0xf8fff7, 0x557c78, 2.7)
  sun = new T.DirectionalLight(0xfff0cf, 4.2)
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
  clipCityUnderStreet(greenTrees.root, streetWindow.uniform)
  scene.add(greenTrees.root)
  greenTreesReady = greenTrees.load()
  loadNanchangParkLayer()
  amapRoot = new T.Group()
  scene.add(amapRoot)
  // 高德影像是可选参照层。首屏不请求它，让地形和建筑先完成可见的三维总览，
  // 用户点击“高德”或“卫星”后再加载瓦片。
  roadsRoot = new T.Group()
  scene.add(roadsRoot)
  loadCityData().then(data => {
    if (!disposed && roadsRoot) roadsRoot.add(makeSurfaceRoadNetwork(data))
  }).catch(cause => console.warn('南昌地面道路暂不可用', cause))
  // 公开建筑轮廓由 buildings.js 统一构建，并按视距切换远近 LOD。
  loadNanchangBuildingLayer()
  loadNanchangBlocks()
  landmarkRoot = new T.Group()
  for (const place of nanchangPlaces) landmarkRoot.add(makeLandmark(place))
  scene.add(landmarkRoot)
  roadLabels = createRoadLabels(mapOverlay.value, cityHeight)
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
  window.addEventListener('resize', resize)
  animate()
}

function rememberPointer(event) { pointerDown = { x: event.clientX, y: event.clientY } }
function pickPlace(event) {
  if (!layers.value.landmarks || firstPerson.value || !pointerDown || Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 6) return
  const rect = renderer.domElement.getBoundingClientRect()
  const coords = new T.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1)
  raycaster.setFromCamera(coords, camera)
  const hit = raycaster.intersectObjects(interactive, true)[0]
  if (!hit) return
  let node = hit.object
  while (node && !node.userData.place) node = node.parent
  if (node?.userData.place) showPlace(node.userData.place)
}

function animate() {
  if (disposed) return
  raf = requestAnimationFrame(animate)
  const dt = Math.min(.05, clock.getDelta())
  if (firstPerson.value) {
    walkController?.update(dt)
  } else {
    orbit.update()
    if (orbitSpin && playing.value) {
      const offset = camera.position.clone().sub(orbit.target)
      offset.applyAxisAngle(new T.Vector3(0, 1, 0), dt * .22)
      camera.position.copy(orbit.target).add(offset)
      orbit.update()
    }
  }
  const overviewLabels = !firstPerson.value && layers.value.labels && camera.position.distanceTo(orbit.target) > 2600
  if (landmarkRoot) {
    landmarkRoot.visible = layers.value.landmarks
    landmarkRoot.traverse(node => { if (node.isSprite) node.visible = false })
  }
  if (!overviewLabels) districtLabels.forEach(label => { label.hidden = true })
  // 总览隐藏建筑，街区和漫游显示公开轮廓并按网格裁剪。
  const viewDistance = firstPerson.value ? 0 : camera.position.distanceTo(orbit.target)
  if (scenicActivity) {
    scenicActivity.root.visible = viewDistance < 90
    if (viewDistance < 90) scenicActivity.update(performance.now() / 1000, !playing.value)
  }
  streetWindow?.update(firstPerson.value ? camera.position.x : orbit.target.x,
    firstPerson.value ? camera.position.z : orbit.target.z, viewDistance,
    focusedRoad.value?.name || selected.value?.walkStreet?.name || '', layers.value, playing.value)
  if (greenTrees) {
    greenTrees.root.visible = layers.value.base && !layers.value.amap
    if (greenTrees.root.visible) greenTrees.update(
      firstPerson.value ? camera.position.x : orbit.target.x,
      firstPerson.value ? camera.position.z : orbit.target.z,
      firstPerson.value ? 0 : viewDistance,
      landmarkGreenExclusions
    )
  }
  if (parkLayer) {
    parkLayer.update(firstPerson.value ? camera.position.x : orbit.target.x,
      firstPerson.value ? camera.position.z : orbit.target.z,
      layers.value.base && !layers.value.amap ? viewDistance : Infinity)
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
    buildingLayer.update(firstPerson.value ? camera.position.x : orbit.target.x,
      firstPerson.value ? camera.position.z : orbit.target.z, viewDistance, firstPerson.value)
    buildingLayer.root.visible = layers.value.blocks
  }
  if (blockLayer) {
    blockLayer.update(firstPerson.value ? camera.position.x : orbit.target.x,
      firstPerson.value ? camera.position.z : orbit.target.z, viewDistance, firstPerson.value)
    blockLayer.root.visible = blockLayer.root.visible && layers.value.blocks
  }
  updateDistrictLabels()
  const left = Math.max(0, panelInset(host.value?.clientWidth || 0, host.value?.clientHeight || 0) - 10)
  roadLabels?.update(camera, {
    enabled: !firstPerson.value && layers.value.labels && layers.value.roads,
    distance: viewDistance, inset: left, bottom: 88,
    centerX: orbit.target.x, centerZ: orbit.target.z, occupied: []
  })
  scene.background = firstPerson.value ? (day.value ? walkSky : nightSky) : null
  renderer.render(scene, camera)
}
const clock = new T.Clock()
function panelInset(width, height) {
  if (firstPerson.value || collapsed.value || height <= 535 || width <= 520) return 0
  return width > 820 ? 340 : 330
}
function resize() {
  if (!renderer || !host.value) return
  const width = host.value.clientWidth || 1
  const height = host.value.clientHeight || 1
  renderer.setSize(width, height)
  const inset = panelInset(width, height)
  const sheetOffset = width <= 520 && !firstPerson.value && !collapsed.value && (selected.value || focusedRoad.value) ? height * .18 : 0
  camera.setViewOffset(width, height, -inset / 2, 28 + sheetOffset, width, height)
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
watch(focusedRoad, () => { if ((host.value?.clientWidth || 0) <= 520) resize() })
watch(choosing, value => walkController?.pause(value))
function stopCameraMotion() {
  clearInterval(tourTimer)
  tourTimer = null
  orbitSpin = false
  cameraMode.value = ''
}
function setCameraView(target, direction, distance = 900) {
  if (!renderer || !orbit || !camera || loading.value || error.value) return
  exitFirstPerson()
  homeView = false
  orbit.target.set(target.x, cityHeight(target.x, target.z) + 2, target.z)
  const vector = new T.Vector3(...direction).normalize().multiplyScalar(distance)
  camera.position.set(target.x + vector.x, cityHeight(target.x + vector.x, target.z + vector.z) + Math.max(.3, vector.y), target.z + vector.z)
  orbit.update()
}
function onDistrict(district) {
  stopCameraMotion()
  selected.value = null
  focusedRoad.value = null
  activeDistrict.value = district.name
  setCameraView(district, [.86, .62, .86], 1100)
}
function onPan() {
  panning.value = !panning.value
  if (!orbit) return
  orbit.enablePan = true
  orbit.mouseButtons.LEFT = panning.value ? T.MOUSE.PAN : T.MOUSE.ROTATE
  orbit.mouseButtons.RIGHT = panning.value ? T.MOUSE.ROTATE : T.MOUSE.PAN
}
function onView(option) {
  if (!orbit || loading.value || error.value) return
  stopCameraMotion()
  if (option === 'walk') return launchCityWalk()
  const place = nanchangPlaces.find(item => item.id === option)
  const target = { x: orbit.target.x, z: orbit.target.z }
  const dirs = { top: [0, 1, .006], east: [1, .44, 0], south: [0, .44, 1], west: [-1, .44, 0], north: [0, .44, -1] }
  if (dirs[option]) return setCameraView(target, dirs[option], Math.max(1.5, orbit.getDistance()))
  if (place) showPlace(place)
}
function onTour() {
  if (cameraMode.value === 'tour') return stopCameraMotion()
  stopCameraMotion()
  cameraMode.value = 'tour'
  const list = nanchangPlaces.filter(place => ['tengwang', 'shengjin', 'nanchang-star', 'bayi-museum'].includes(place.id))
  let index = 0
  const visit = () => {
    const place = list[index++ % list.length]
    showPlace(place, true)
  }
  visit()
  tourTimer = setInterval(visit, 5200)
}
function onOrbit() {
  if (cameraMode.value === 'orbit') return stopCameraMotion()
  stopCameraMotion()
  cameraMode.value = 'orbit'
  orbitSpin = true
}
function onMotion() {
  playing.value = !playing.value
  if (!playing.value) stopCameraMotion()
}
function onNorth() {
  if (!orbit) return
  stopCameraMotion()
  const offset = camera.position.clone().sub(orbit.target)
  const angle = Math.atan2(offset.x, offset.z)
  offset.applyAxisAngle(new T.Vector3(0, 1, 0), -angle)
  camera.position.copy(orbit.target).add(offset)
  orbit.update()
}
function onZoom(factor) {
  if (!orbit) return
  stopCameraMotion()
  const offset = camera.position.clone().sub(orbit.target).multiplyScalar(factor)
  const length = T.MathUtils.clamp(offset.length(), orbit.minDistance, orbit.maxDistance)
  offset.setLength(length)
  camera.position.copy(orbit.target).add(offset)
  orbit.update()
}
function selectWalkPlace(place) {
  exitFirstPerson()
  enterFirstPerson(place)
}
function returnCity() {
  resetView()
}
function onWindowKeydown(event) {
  if (firstPerson.value && event.code === 'Escape') {
    event.preventDefault()
    if (walkHud.value?.close()) return
    if (choosing.value) { choosing.value = false; return }
    exitFirstPerson()
  }
}
function setDay(value) {
  day.value = value
  if (hemi) hemi.intensity = value ? 2.7 : 1.1
  if (sun) { sun.intensity = value ? 4.2 : .65; sun.color.set(value ? 0xfff0cf : 0xaac8ff) }
  walkController?.resize?.()
}
async function dress(look) {
  walkLook.value = look
  choosing.value = false
  if (!walkController) await launchCityWalk()
  walkController?.dress(look)
}
async function launchCityWalk() {
  if (!orbit || loading.value || error.value || firstPerson.value) return
  if (selected.value) return enterFirstPerson(selected.value)
  try {
    const data = await loadCityData()
    if (disposed || firstPerson.value) return
    const target = focusedRoad.value || orbit.target
    const road = nearestWalkStreet(data.names, target.x, target.z, focusedRoad.value?.name || '')
      || nearestWalkStreet(data.names, target.x, target.z)
    if (!road) return
    enterFirstPerson({
      id: 'street', name: road.name, area: activeDistrict.value || '南昌市',
      x: road.x, z: road.z, walkStreet: road,
      description: '沿公开道路中心线附近的街区步行。',
      detail: '道路与建筑参考公开地图，路缘和示意街坊位置需现场核实。'
    })
  } catch (cause) { console.warn('街道漫游数据暂不可用', cause) }
}
function showPlace(place, keepMotion = false) {
  if (!place || !orbit || !camera || loading.value || error.value) return
  if (!keepMotion) stopCameraMotion()
  homeView = false
  activeDistrict.value = ''
  focusedRoad.value = null
  selected.value = place
  if (firstPerson.value) return
  orbit.target.set(place.x, cityHeight(place.x, place.z) + 2, place.z)
  const direction = new T.Vector3(.86, .62, .86).normalize()
  const distance = place.id === 'wanshougong' ? 14 : place.id === 'jiangxi-museum' ? 24 : 42
  const height = place.id === 'wanshougong' ? 8.5 : place.id === 'jiangxi-museum' ? 14 : 24
  const viewpoint = new T.Vector3(place.x, cityHeight(place.x, place.z), place.z).addScaledVector(direction, distance)
  viewpoint.y = cityHeight(viewpoint.x, viewpoint.z) + height
  camera.position.copy(viewpoint)
  orbit.update()
  // 景点近景切到更高分辨率瓦片，避免整市低级别影像在近处被放大。
  if (layers.value.amap) loadAmapBase(amapStyle.value, { center: place, zoom: 14, grid: 5 })
}
function focusRoad(road) {
  if (!road || !orbit || !camera || loading.value || error.value) return
  homeView = false
  activeDistrict.value = ''
  focusedRoad.value = road
  stopCameraMotion()
  selected.value = null
  exitFirstPerson()
  orbit.target.set(road.x, cityHeight(road.x, road.z), road.z)
  const direction = new T.Vector3(.86, .62, .86).normalize()
  const viewpoint = new T.Vector3(road.x, cityHeight(road.x, road.z), road.z).addScaledVector(direction, 48)
  viewpoint.y = cityHeight(viewpoint.x, viewpoint.z) + 27
  camera.position.copy(viewpoint)
  orbit.update()
  if (layers.value.amap) loadAmapBase(amapStyle.value, { center: road, zoom: 14, grid: 5 })
}
function resetView() {
  stopCameraMotion()
  activeDistrict.value = ''
  focusedRoad.value = null
  selected.value = null
  if (selectedLabel) selectedLabel.hidden = true
  exitFirstPerson()
  homeView = true
  resize()
  if (layers.value.amap) loadAmapBase(amapStyle.value)
}
function setLabelsVisible(visible) {
  landmarkRoot?.traverse(node => { if (node.isSprite) node.visible = visible })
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
  activeScenicStop.value = null
  walkNotice.value = ''
  scenicActivity?.dispose()
  scenicActivity = null
  if (scene && place && hasDetailedModel.value && selectedScenicStops.value.length) {
    const base = cityHeight(place.x, place.z)
    const ground = { stand(x, z) {
      const a = place.x + x * .1, b = place.z + z * .1
      if ((walkSurface && !walkSurface(a,b)) || buildingLayer?.blocked(a,b,.07)
        || blockLayer?.blocked(a,b,.07) || insideLandmarkObstacles(landmarkCollisionBoxes,a,b,.07)) return
      return { x, z, y: (cityHeight(a,b) - base) * 10 }
    } }
    const stops = selectedScenicStops.value.filter(stop => !stop.mapPoint).map(stop => {
      const x = stop.dx * 10, z = stop.dz * 10
      return [stop.name,x,ground.stand(x,z)?.y || 0,z,(stop.targetDx ?? 0) * 10,
        (stop.targetHeight ?? 0) * 10,(stop.targetDz ?? 0) * 10]
    })
    scenicActivity = activityOnPaths(stops, ground)
    if (scenicActivity) {
      scenicActivity.root.scale.setScalar(.1)
      scenicActivity.root.position.set(place.x,base,place.z)
      scene.add(scenicActivity.root)
    }
  }
  if (place) ensureSelectedLabel(place)
  else if (selectedLabel) selectedLabel.hidden = true
  if ((host.value?.clientWidth || 0) <= 520) resize()
}, { flush: 'sync' })
function focusScenicStop(stop) {
  if (!selected.value || !orbit || !camera) return
  stopCameraMotion()
  walkNotice.value = ''
  activeScenicStop.value = stop
  const x = selected.value.x + stop.dx, z = selected.value.z + stop.dz
  const y = cityHeight(x, z)
  const length = Math.hypot(stop.dx, stop.dz) || 1
  const tx = selected.value.x + (stop.targetDx ?? 0), tz = selected.value.z + (stop.targetDz ?? 0)
  orbit.target.set(tx, cityHeight(tx, tz) + (stop.targetHeight ?? 1.5), tz)
  camera.position.set(x + (stop.mapPoint ? 4 : stop.dx / length * 4), y + 3,
    z + (stop.mapPoint ? 4 : stop.dz / length * 4))
  orbit.update()
}

// 在市域总览上投影区县名称，避免远景只剩下几何体而缺少地图语义。
function updateDistrictLabels() {
  if (!mapOverlay.value) return
  const visible = !firstPerson.value && layers.value.labels && camera.position.distanceTo(orbit.target) > 2600
  const closeVisible = !firstPerson.value && layers.value.labels && camera.position.distanceTo(orbit.target) <= 2600
  const width = host.value?.clientWidth || 1
  const height = host.value?.clientHeight || 1
  const left = Math.max(0, panelInset(width, height) - 10)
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
// 漫游起点和移动过程共用同一套地面与建筑碰撞判断。
function walkBlocked(x, z, margin = .02) {
  return (walkSurface && !walkSurface(x, z))
    || (layers.value.blocks && (buildingLayer?.blocked?.(x, z, margin) || blockLayer?.blocked?.(x, z, margin)))
    || (layers.value.landmarks && insideLandmarkObstacles(landmarkCollisionBoxes, x, z, margin))
}
function walkStart(place, stop = null) {
  const originX = place.x + (stop?.dx || 0), originZ = place.z + (stop?.dz || 0)
  // The map uses one scene unit per 10 metres. Start outside the landmark
  // and keep the eye at a human height above the local ground.
  const street = place.walkStreet
  const radii = stop?.mapPoint ? [.5, .8, 1.2, 2, 3, 4, 6, 8, 10] : stop ? [.3, .6, 1, 1.5, 2] : place.id === 'bayi-museum' ? [8, 12, 16, 20, 25]
    : place.id === 'nanchang-star' ? [30, 36, 42, 50]
    : ['tengwang', 'shengjin', 'bayi-square', 'wangteng-park'].includes(place.id) ? [18, 22, 25, 30] : [8, 12, 18, 25]
  // 展馆与摩天轮从正面起步，其余地标优先从东侧接近。
  const frontAngle = ['bayi-museum', 'nanchang-star'].includes(place.id) ? Math.PI / 2 : 0
  const angles = [0, 1, -1, 2, -2, 3, -3, 4]
  const radialOffset = (radius, i) => {
    const angle = frontAngle + i * Math.PI / 4
    return [Math.cos(angle) * radius, Math.sin(angle) * radius]
  }
  const spawnCandidates = street ? [1, -1].flatMap(side => [0, .35, .8, 1.5].map(extra => {
    const radius = street.halfWidth + .15 + extra
    return [-street.tz * radius * side, street.tx * radius * side]
  })) : stop?.mapPoint ? radii.flatMap(radius => angles.map(i => radialOffset(radius, i)))
    : [...(stop ? [[0, 0]] : []), ...angles.flatMap(i => radii.map(radius => radialOffset(radius, i)))]
  const modeled = DETAILED_LANDMARK_IDS.includes(place.id) || place.id === 'wangteng-park'
  const spawn = chooseWalkSpawn(originX, originZ, spawnCandidates, walkBlocked,
    layers.value.landmarks ? landmarkCollisionBoxes : [], modeled && !stop)
  if (!spawn || walkBlocked(originX + spawn[0], originZ + spawn[1], .02)) return null
  const targetX = stop ? place.x + (stop.targetDx ?? 0) : originX + (street ? street.tx * 3 : 0)
  const targetZ = stop ? place.z + (stop.targetDz ?? 0) : originZ + (street ? street.tz * 3 : 0)
  return {
    x: originX + spawn[0], z: originZ + spawn[1],
    targetX, targetZ,
    targetY: cityHeight(targetX, targetZ) + (stop?.targetHeight ?? (street ? .17 : place.id === 'nanchang-star' ? 8 : place.id === 'bayi-museum' ? 1.1 : radii[0] === 18 || stop ? 2 : .7))
  }
}
function selectScenicStop(stop) {
  if (!selected.value || !selectedScenicStops.value.includes(stop)) return
  const start = walkController ? walkStart(selected.value, stop) : null
  if (walkController && !start) { walkNotice.value = '附近没有可用的步行落点，请选择其他地点。'; return }
  walkNotice.value = ''
  activeScenicStop.value = stop
  if (start) walkController?.jump(start)
}
function enterFirstPerson(place = selected.value || nanchangPlaces[0], stop = place === selected.value ? activeScenicStop.value : null) {
  if (!renderer || !scene || !camera || !orbit || loading.value || error.value) return
  const defaultStop = (!DETAILED_LANDMARK_IDS.includes(place.id) || place.id === 'wanshougong' || place.id === 'jiangxi-museum')
    ? scenicStopsFor(place)[0] : null
  const destination = stop || defaultStop
  const start = walkStart(place, destination)
  if (!start) { walkNotice.value = '附近没有可用的步行落点，请选择其他地点。'; return }
  walkNotice.value = ''
  homeView = false
  selected.value = place
  activeScenicStop.value = destination ? selectedScenicStops.value.find(item => item.name === destination.name) || null : null
  layersOpen.value = false
  walkController?.dispose()
  walkState.value = null
  walkController = createNanchangWalk({
    canvas: renderer.domElement,
    camera,
    scene,
    heightAt: cityHeight,
    blocked: walkBlocked,
    look: walkLook.value,
    onState: state => { walkState.value = state }
  })
  walkController.jump(start)
  setLabelsVisible(false)
  firstPerson.value = true
  orbit.enabled = false
}
function exitFirstPerson() {
  const wasWalking = firstPerson.value
  firstPerson.value = false
  walkController?.dispose()
  walkController = null
  walkState.value = null
  if (camera) {
    camera.fov = 38
    camera.rotation.order = 'XYZ'
    camera.updateProjectionMatrix()
  }
  if (orbit) orbit.enabled = true
  setLabelsVisible(layers.value.labels)
  if (wasWalking && selected.value?.walkStreet) {
    const street = selected.value
    selected.value = null
    focusRoad(street)
  } else if (wasWalking && selected.value) showPlace(selected.value)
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
  window.addEventListener('keydown', onWindowKeydown)
})
onBeforeUnmount(() => {
  disposed = true
  cancelAnimationFrame(raf)
  window.removeEventListener('resize', resize)
  window.removeEventListener('keydown', onWindowKeydown)
  stopCameraMotion()
  renderer?.domElement.removeEventListener('pointerdown', rememberPointer)
  renderer?.domElement.removeEventListener('pointerup', pickPlace)
  roadLabels?.dispose?.()
  walkController?.dispose?.()
  orbit?.dispose()
  buildingLayer?.dispose?.()
  blockLayer?.dispose?.()
  parkLayoutJob?.cancel()
  parkLayer?.dispose()
  greenTrees?.dispose()
  streetWindow?.dispose()
  scenicActivity?.dispose()
  localTerrain?.dispose()
  renderer?.dispose()
  renderer?.domElement.remove()
})
</script>

<template>
  <main class="nanchang-map" :class="{ 'is-first-person': firstPerson, 'is-collapsed': collapsed, 'is-night': !day }">
    <div ref="host" class="nanchang-canvas" aria-label="南昌市三维地图，拖动旋转，滚轮缩放"></div>
    <div ref="mapOverlay" class="nanchang-map-overlay"></div>
    <div v-if="walkNotice" class="nc-walk-notice" role="status">
      {{ walkNotice }} <button aria-label="关闭提示" @click="walkNotice = ''">×</button>
    </div>
    <WalkHud v-if="firstPerson && walkState && walkController" ref="walkHud"
      :place="selected" :places="nanchangPlaces" :stops="selectedScenicStops" :active-stop="activeScenicStop"
      :walk="walkController" :state="walkState" :look="walkLook" :day="day"
      @leave="exitFirstPerson" @city="returnCity" @choose="choosing = true" @sun="setDay(!day)"
      @select="selectWalkPlace" @select-stop="selectScenicStop"/>
    <CharacterStudio v-if="choosing" apply-label="选好去漫游" @apply="dress" @close="choosing = false"/>
    <template v-if="!firstPerson && !loading && !error">
      <div class="nanchang-header">
        <div class="nanchang-header__actions">
          <button @click="setDay(!day)"><Sun v-if="day"/><Moon v-else/>{{ day ? '白天' : '夜晚' }}</button>
          <button :aria-expanded="layersOpen" @click="layersOpen = !layersOpen"><Layers/>图层</button>
        </div>
      </div>
      <div class="nc-launch nc-plate">
        <button aria-label="选择漫游角色" @click="stopCameraMotion(); choosing = true"><img :src="portrait(walkLook.id)" alt=""/>{{ personFor(walkLook.id).name }}</button>
        <button @click="stopCameraMotion(); launchCityWalk()"><Footprints/>城市漫游</button>
      </div>
      <AtlasControls :districts="nanchangDistricts" :active-district="activeDistrict" :panning="panning"
        :mode="cameraMode" :playing="playing" :places="nanchangPlaces"
        @district="onDistrict" @reset="resetView" @pan="onPan" @view="onView" @tour="onTour"
        @orbit="onOrbit" @motion="onMotion" @north="onNorth" @zoom="onZoom"/>
    </template>
    <aside v-if="layersOpen && !firstPerson" class="atlas-layer-pop glass" aria-label="地图图层">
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
    <aside v-if="!firstPerson && !loading && !error" class="nanchang-panel glass" :class="{ folded: collapsed, 'has-selection': selected || focusedRoad }">
      <button v-if="collapsed" class="panel-fold" @click="collapsed = false">展开南昌三维地图</button>
      <div v-if="!collapsed && selected" class="nc-guide">
        <button class="nc-guide-back" @click="selected = null"><ArrowLeft/>返回南昌地图</button>
        <small>{{ selected.area }} · {{ selected.category }}</small>
        <h2>{{ selected.name }}</h2><p>{{ selected.description }}</p>
        <button class="nc-guide-back" @click="showPlace(selected)"><Focus/>在市域地图查看周边</button>
        <h3>景区导览</h3>
        <div v-if="selectedScenicStops.length" class="nc-scenic-stops" aria-label="景区游览地点">
          <button v-for="stop in selectedScenicStops" :key="stop.name"
            :aria-pressed="activeScenicStop === stop" @click="focusScenicStop(stop)">{{ stop.name }}</button>
        </div>
        <p v-if="selectedScenicStops.some(stop => stop.mapPoint)" class="detail-note">附近地点来自地图标注，可能位于景区外，入口尚未测绘。</p>
        <button class="detail-walk" @click="enterFirstPerson(selected)"><Footprints/>进入第一视角</button>
        <p class="detail-note">{{ hasDetailedModel ? selected.detail : '当前显示公开建筑轮廓与示意街坊，此景点尚未制作独立细化模型。' }}</p>
        <p class="detail-note">游览点为三维场景中的参考位置。</p>
      </div>
      <div v-if="!collapsed && !selected && focusedRoad" class="nc-guide">
        <button class="nc-guide-back" @click="focusedRoad = null"><ArrowLeft/>返回南昌地图</button>
        <small>街道导览</small><h2>{{ focusedRoad.name }}</h2>
        <p>查看道路周边建筑与街区，进入第一视角沿街漫游。</p>
        <button class="detail-walk" @click="launchCityWalk"><Footprints/>进入第一视角</button>
      </div>
      <template v-if="!collapsed && !selected && !focusedRoad">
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
          <button v-for="t in ['景区','街道']" :key="t" :aria-pressed="section === t" @click="section = t">{{ t }}<span v-if="t === '景区'">{{ nanchangPlaces.length }}</span></button>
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
      </template>
    </aside>
    <div v-if="loading || error" class="nanchang-status glass">{{ error || '正在构建南昌市三维地图…' }}</div>
    <footer class="nanchang-footer">© OpenStreetMap 贡献者 · 地形高程数据</footer>
  </main>
</template>

