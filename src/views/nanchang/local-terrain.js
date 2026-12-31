import * as T from 'three'

// Vector coordinates in city.json are metres. The scene uses ten metres per unit.
const METRES_PER_UNIT = 10
const OVERVIEW_SPAN = 14400
const SIZE = 2048
const LAND_COLORS = { residential: '#e6dfc9', commercial: '#e6d6b9', industrial: '#d0d6ce', retail: '#eddcc0' }
const ROAD_COLORS = ['#e6a163', '#e8ae75', '#edbd86', '#f6d6a0', '#f4e5c7', '#fff8e5', '#e9e1cc', '#f9efd9', '#9b9e91']
const ROAD_WIDTHS = [26, 22, 17, 13, 10, 7, 3, 5, 8]

// Store bounds once so redraws only trace features in the current map window.
function bounds(path) {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity
  for (let i = 0; i + 1 < path.length; i += 2) {
    minX = Math.min(minX, path[i]); maxX = Math.max(maxX, path[i])
    minZ = Math.min(minZ, path[i + 1]); maxZ = Math.max(maxZ, path[i + 1])
  }
  return [minX, minZ, maxX, maxZ]
}

function feature(kind, path) {
  return { kind, path, bounds: bounds(path) }
}

// Quantize the window size to avoid repainting on every small zoom movement.
export function terrainPatchSpan(distance) {
  const desired = Math.max(40, distance * 3.5)
  return 40 * 1.65 ** Math.ceil(Math.log(desired / 40) / Math.log(1.65))
}

// A cartographic layer painted from the same projected vectors as the city data.
// It is blended into the overview on the terrain mesh itself, without offset planes.
export function createLocalTerrainLayer() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const ctx = canvas.getContext('2d')
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  const frame = new T.Vector3(.5, .5, 1)
  const enabled = { value: 0 }
  const controller = new AbortController()
  let data = null, last = null, disposed = false

  function attach(material) {
    material.onBeforeCompile = shader => {
      shader.uniforms.localAtlas = { value: texture }
      shader.uniforms.localFrame = { value: frame }
      shader.uniforms.localEnabled = enabled
      shader.fragmentShader = `uniform sampler2D localAtlas;\nuniform vec3 localFrame;\nuniform float localEnabled;\n${shader.fragmentShader}`
        .replace('#include <map_fragment>', `
          #include <map_fragment>
          vec2 patchUv = (vMapUv - localFrame.xy) * localFrame.z + 0.5;
          float edge = max(abs(patchUv.x - 0.5), abs(patchUv.y - 0.5));
          float blend = (1.0 - smoothstep(0.42, 0.5, edge)) * localEnabled;
          if (blend > 0.0) {
            vec3 detail = texture2D(localAtlas, clamp(patchUv, 0.0, 1.0)).rgb;
            diffuseColor.rgb = mix(diffuseColor.rgb, detail, blend);
          }`)
    }
    material.customProgramCacheKey = () => 'nanchang-local-terrain-v1'
    material.needsUpdate = true
  }

  async function load() {
    try {
      const read = async url => {
        const response = await fetch(url, { signal: controller.signal })
        if (!response.ok) throw new Error(`${url} ${response.status}`)
        return response.json()
      }
      const [city, land] = await Promise.all([read('/nanchang/city.json'), read('/nanchang/landuse.json')])
      if (disposed) return
      data = {
        land: land.map(([kind, path]) => feature(kind, path)),
        water: city.lakes.map(rings => ({ rings, bounds: bounds(rings[0] || []) })),
        streams: city.streams.map(([kind, path]) => feature(kind, path)),
        roads: city.roads.map(([kind, path]) => feature(kind, path))
      }
    } catch (error) {
      if (!disposed) console.warn('南昌近景地图图层暂不可用', error)
    }
  }

  function paint(x, z, span, showRoads) {
    const left = (x - span / 2) * METRES_PER_UNIT
    const top = (z - span / 2) * METRES_PER_UNIT
    const metres = span * METRES_PER_UNIT, right = left + metres, bottom = top + metres
    const px = SIZE / metres
    const visible = b => b[0] <= right && b[2] >= left && b[1] <= bottom && b[3] >= top
    const path = p => {
      if (p.length < 4) return
      ctx.moveTo((p[0] - left) * px, (p[1] - top) * px)
      for (let i = 2; i + 1 < p.length; i += 2) ctx.lineTo((p[i] - left) * px, (p[i + 1] - top) * px)
    }
    ctx.fillStyle = '#d8dfc5'
    ctx.fillRect(0, 0, SIZE, SIZE)
    ctx.lineJoin = ctx.lineCap = 'round'
    for (const plot of data.land) if (visible(plot.bounds)) {
      ctx.fillStyle = LAND_COLORS[plot.kind] || '#dce3cc'
      ctx.beginPath(); path(plot.path); ctx.closePath(); ctx.fill()
    }
    ctx.fillStyle = '#75b3bc'
    for (const water of data.water) if (visible(water.bounds)) {
      ctx.beginPath()
      for (const ring of water.rings) { path(ring); ctx.closePath() }
      ctx.fill('evenodd')
    }
    for (const kind of [0, 1]) {
      ctx.beginPath()
      for (const line of data.streams) if (line.kind === kind && visible(line.bounds)) path(line.path)
      ctx.strokeStyle = '#72b0bb'
      ctx.lineWidth = Math.max(kind ? 2.5 : 1.25, px * (kind ? 24 : 7))
      ctx.stroke()
    }
    if (showRoads) for (let kind = 8; kind >= 0; kind--) {
      if (span > 700 && kind > 3 && kind !== 8 || span > 250 && kind > 5 && kind !== 8) continue
      ctx.beginPath()
      for (const road of data.roads) if (road.kind === kind && visible(road.bounds)) path(road.path)
      const width = Math.max(kind < 3 ? 2.1 : 1.25, px * ROAD_WIDTHS[kind])
      ctx.strokeStyle = kind < 3 ? '#fff0d3' : '#c8c4aa'
      ctx.lineWidth = width + Math.max(1, px * 2)
      ctx.stroke()
      ctx.strokeStyle = ROAD_COLORS[kind]
      ctx.lineWidth = width
      ctx.stroke()
    }
    texture.needsUpdate = true
  }

  // Return whether the detail window is active so callers can hide duplicate road meshes.
  function update(x, z, distance, showRoads = true) {
    const span = terrainPatchSpan(distance)
    if (!data || !ctx || !Number.isFinite(span) || span > 2000) {
      enabled.value = 0
      return false
    }
    enabled.value = 1
    if (last && last.span === span && last.showRoads === showRoads && Math.hypot(x - last.x, z - last.z) < span * .12) return true
    const step = span * .08
    const cx = Math.round(x / step) * step, cz = Math.round(z / step) * step
    paint(cx, cz, span, showRoads)
    frame.set(.5 + cx / OVERVIEW_SPAN, .5 - cz / OVERVIEW_SPAN, OVERVIEW_SPAN / span)
    last = { x: cx, z: cz, span, showRoads }
    return true
  }

  function dispose() {
    disposed = true
    controller.abort()
    texture.dispose()
    data = last = null
  }
  return { attach, load, update, dispose }
}
