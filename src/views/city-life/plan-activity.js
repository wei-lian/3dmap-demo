import * as T from 'three'
import { createCityLife } from './city-life.js'
import { createStreetFurniture } from './street-furniture.js'
import { touches } from '../shaoxing/street-plan.js'

// A metre-based street plan is shared by both atlases. Keep a small spatial
// index so moving actors can check building clearances without scanning a city.
export function planActivity(plan, heightAt = (x,z,kind) => kind === 'person' ? .974 : 1,
  { focus = [0,0], direction = null } = {}) {
  const cells = new Map(), cell = 32
  for (const site of plan.sites || []) {
    const ring = site.parcel || site.ring
    if (!ring?.length) continue
    const xs = ring.map(p => p[0]), zs = ring.map(p => p[1])
    for (let x = Math.floor((Math.min(...xs)-2)/cell); x <= Math.floor((Math.max(...xs)+2)/cell); x++) {
      for (let z = Math.floor((Math.min(...zs)-2)/cell); z <= Math.floor((Math.max(...zs)+2)/cell); z++) {
        const key = x + ':' + z
        if (!cells.has(key)) cells.set(key, [])
        cells.get(key).push(ring)
      }
    }
  }
  const allowed = (x, z) => Math.max(Math.abs(x), Math.abs(z)) < 311
    && !plan.keepClear?.(x, z, 1)
    && !plan.wet?.(x, z)
    && !(cells.get(Math.floor(x/cell) + ':' + Math.floor(z/cell)) || []).some(r => touches(r, x, z, .85))
  const streets = [...(plan.streets || [])]
    .filter(s => s.rank <= 7 && s.length >= 18)
    .sort((a,b) => (a.distance(...focus) - (a.active ? 18 : 0)) - (b.distance(...focus) - (b.active ? 18 : 0)))
    .slice(0, 64)
  const routes = streets.map(s => ({ points: [[s.ax,s.az],[s.bx,s.bz]], halfWidth: s.half,
    sidewalk: s.rank <= 4 ? 3.45 : 2.28, pedestrianOnly: s.rank >= 6, furniture: false }))
  const root = new T.Group()
  root.name = '街道行人与交通'
  const life = createCityLife({ routes, unitsPerMetre: 1, seed: Math.round(plan.x*17+plan.z*29),
    heightAt, allowed, furniture: false, focus, focusDirection: direction })
  const furniture = createStreetFurniture({
    roads: (plan.streets || []).filter(s => s.rank >= 1 && s.rank <= 5 && s.distance(0,0) < 330)
      .map(s => ({ ax:s.ax, az:s.az, bx:s.bx, bz:s.bz, rank:s.rank, halfWidth:s.half })),
    buildings: (plan.sites || []).map(s => s.parcel || s.ring),
    greenAreas: (plan.water || []).map(rings => rings[0]),
    // Detailed street models already contain their own lamps. District meshes
    // need lamps from this layer as well.
    kinds: plan.homes ? ['bench','bin'] : ['lamp','bench','bin'], limit: 310,
    blocked: (x,z) => !allowed(x,z),
    heightAt: (x,z) => heightAt(x,z,'person')
  })
  root.add(life.root, furniture.root)
  let last, elapsed = 0
  return { root, update(time, paused = false) {
    if (last !== undefined && !paused) elapsed += Math.min(.1, Math.max(0, time - last))
    last = time
    life.update(elapsed)
  }, dispose() {
    life.dispose(); furniture.dispose(); root.removeFromParent()
  } }
}
