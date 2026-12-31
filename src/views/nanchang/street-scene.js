import { neighbourhood, touches } from '../shaoxing/street-plan.js'
import { streetModel } from '../shaoxing/street.js'
import { infill } from '../shaoxing/street-homes.js'
import { LANDMARK_BOUNDS } from './buildings.js'
import { nanchangPlaces } from './places.js'
import { clipTengwangRoads } from './landmark-road-mask.js'
import { planting } from '../shaoxing/street-land.js'
import { grove } from '../shaoxing/grove.js'

const METRES_PER_SCENE_UNIT = 10

// The city uses 10 metres per scene unit. The street workshop uses local metres.
// The raw city, building and block files all use projected world metres.
export function createNanchangStreetScene({ road, cityData, buildings = [], blocks,
  plots = [], coverAt, places = nanchangPlaces }) {
  if (!road || !cityData || !blocks) throw new Error('街景需要道路、城市和街坊数据')
  const paths = road.paths || (cityData.names || [])
    .filter(([name]) => name === road.name).map(([, , path]) => path)
  const named = (cityData.names || []).filter(([name]) => name === road.name)
  const rank = Number.isInteger(road.rank) ? road.rank : (named[0]?.[1] ?? 4)
  if (!paths.length) throw new Error(`道路没有可用中心线: ${road.name || '未命名道路'}`)
  const selected = { ...road, rank, paths }
  // The shared planner accepts its atlas centre in kilometres.
  if (Number.isFinite(road.x) && Number.isFinite(road.z)) {
    selected.x = road.x * METRES_PER_SCENE_UNIT / 1000
    selected.z = road.z * METRES_PER_SCENE_UNIT / 1000
  }
  const blockBuffer = blocks instanceof ArrayBuffer ? blocks
    : blocks.buffer.slice(blocks.byteOffset, blocks.byteOffset + blocks.byteLength)
  const plan = neighbourhood(selected, { ...cityData, plots, coverAt }, buildings, blockBuffer)
  plan.coverAt = coverAt

  // Hold modelled landmarks clear while generating infill. The local scene can
  // then be combined with the separately authored landmark at its true centre.
  const reservations = places.filter(p => LANDMARK_BOUNDS[p.id]).map(p => {
    const [hx, hz] = LANDMARK_BOUNDS[p.id].map(n => n * METRES_PER_SCENE_UNIT)
    const x = p.x * METRES_PER_SCENE_UNIT - plan.x
    const z = p.z * METRES_PER_SCENE_UNIT - plan.z
    return { x, z, hx, hz, ring: [[x-hx,z-hz],[x+hx,z-hz],[x+hx,z+hz],[x-hx,z+hz]] }
  }).filter(r => Math.abs(r.x) < 320 + r.hx && Math.abs(r.z) < 320 + r.hz)
  function reserved(x, z, margin = 0) {
    return reservations.some(r => Math.abs(x-r.x) <= r.hx+margin && Math.abs(z-r.z) <= r.hz+margin)
  }
  plan.keepClear = reserved
  plan.sites = plan.sites.filter(site => !reservations.some(r => {
    const xs = site.ring.map(p => p[0]), zs = site.ring.map(p => p[1])
    return Math.min(...xs) <= r.x+r.hx+.5 && Math.max(...xs) >= r.x-r.hx-.5
      && Math.min(...zs) <= r.z+r.hz+.5 && Math.max(...zs) >= r.z-r.hz-.5
  }))
  const guards = reservations.map(r => ({ ring: r.ring, cx: r.x, cz: r.z }))
  plan.sites.push(...guards)
  plan.homes = infill(plan, coverAt)
  plan.sites = plan.sites.filter(site => !guards.includes(site))
  const detail = streetModel(selected, plan)
  clipTengwangRoads(detail.root, { originX: plan.x, originZ: plan.z, street: true })
  const center = { x: plan.x / METRES_PER_SCENE_UNIT, z: plan.z / METRES_PER_SCENE_UNIT }
  const toScene = (x, z) => ({ x: center.x + x / METRES_PER_SCENE_UNIT, z: center.z + z / METRES_PER_SCENE_UNIT })
  const toLocal = (x, z) => ({ x: (x-center.x) * METRES_PER_SCENE_UNIT, z: (z-center.z) * METRES_PER_SCENE_UNIT })
  function blocked(x, z, margin = .35) {
    return Math.abs(x) > 312 || Math.abs(z) > 312 || plan.wet(x,z) || reserved(x,z,margin)
      || plan.sites.some(site => touches(site.ring,x,z,margin))
  }
  return { ...detail, center, toScene, toLocal, blocked }
}

// Street models record avenue trunks during construction. Add the matching
// foliage after the street has been draped, and sample the same ground for
// the additional woodland trunks and crowns.
export function addNanchangStreetCanopy(detail, heightAt) {
  const landscape = detail.root.userData.landscape
  if (!landscape) return
  const { plan, occupied, stops } = landscape
  const trees = planting(plan, occupied, stops)
  const base = heightAt(detail.center.x, detail.center.z)
  const rows = [...trees, ...(plan.avenue || [])].map(([x, , z, h, width, ink]) => {
    const y = .94 + (heightAt(detail.center.x + x * .1, detail.center.z + z * .1) - base) * 10
    return [x, y, z, h, width, ink]
  })
  detail.root.add(grove(rows, true, trees.length))
}
