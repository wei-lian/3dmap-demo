import * as T from 'three'
import { prepareLifeRoute, sampleLifeRoute, routeProgress } from './routes.js'
import { makeLifeModels, PERSON_VARIANTS } from './models.js'

const KINDS = ['car', 'blueCar', 'bicycle', 'scooter', 'leg', 'lamp', 'bench', 'bin',
  ...PERSON_VARIANTS.flatMap(p => [p.body, p.arm])]
const personKind = type => PERSON_VARIANTS.find(p => p.body === type || p.arm === type)
const publicKind = type => type === 'blueCar' ? 'car' : type
function random(seed) {
  let value = (seed | 0) || 0x3f6a2d17
  return () => { value = (value * 1664525 + 1013904223) | 0; return (value >>> 0) / 0x100000000 }
}

// Project a scene point onto a route, returning the distance in metres.
function nearestDistance(route, focus) {
  let best = Infinity, distance = 0
  for (let i = 1; i < route.points.length; i++) {
    const [ax, az] = route.points[i - 1], [bx, bz] = route.points[i]
    const dx = bx - ax, dz = bz - az
    const t = Math.max(0, Math.min(1, ((focus[0] - ax) * dx + (focus[1] - az) * dz) / (dx * dx + dz * dz)))
    const d = (ax + dx * t - focus[0]) ** 2 + (az + dz * t - focus[1]) ** 2
    if (d < best) { best = d; distance = route.lengths[i - 1] + t * (route.lengths[i] - route.lengths[i - 1]) }
  }
  return distance
}

// Convert a route distance and heading to the phase used by routeProgress.
function phaseAt(route, distance, direction) {
  if (route.closed) return distance
  const margin = Math.min(4, route.length * .12), span = route.length - 2 * margin
  return direction > 0 ? distance - margin : 2 * span - (distance - margin)
}

// Route points and heightAt's return value use scene units. Widths, speeds and
// model dimensions use metres. heightAt(x,z,kind) and allowed(x,z,kind) receive
// car, bicycle, scooter, person, lamp, bench or bin. update takes elapsed seconds.
export function createCityLife({ scene = null, routes = [], heightAt = () => 0, unitsPerMetre = 1,
  allowed = () => true, seed = 2026, density = 1, maxEntities = 52, furniture = true,
  focus = null, focusDirection = null } = {}) {
  const units = Number.isFinite(unitsPerMetre) && unitsPerMetre > 0 ? unitsPerMetre : 1
  const rng = random(seed), root = new T.Group()
  root.name = '城市街道活动与设施'
  const prepared = routes.map(source => ({ source, route: prepareLifeRoute(source, units) })).filter(p => p.route)
  const driving = prepared.filter(p => !p.source.pedestrianOnly)
  const entities = [], fixtures = []
  let personIndex = seed | 0
  // Walkers stay on their own sidewalk when they turn around. Vehicles change
  // sides with their heading to follow the right-hand lane.
  const laneOffset = (e, direction) => e.lane * e.side * (e.family === 'walk' ? direction : 1)
  const factor = Math.max(0, Math.min(2, Number(density) || 0))
  const cap = Math.max(0, Math.min(160, Math.floor(maxEntities)))
  function addEntity(type, item) {
    if (!item || entities.length >= cap) return false
    const { source, route } = item
    const pedestrianOnly = Boolean(source.pedestrianOnly)
    const lane = type === 'person'
      ? (pedestrianOnly ? route.halfWidth * .48 : route.halfWidth + route.sidewalk * .53)
      : Math.max(.35, route.halfWidth * (type === 'car' || type === 'blueCar' ? .43 : .83))
    const family = type === 'person' ? 'walk' : type === 'car' || type === 'blueCar' ? 'drive' : 'cycle'
    const peers = entities.filter(e => e.route === route && e.family === family)
    const spacing = family === 'drive' ? 11 : family === 'cycle' ? 5 : 2.2
    if (peers.length >= Math.max(1, Math.floor((route.length - 8) * 2 / spacing))) return false
    const speed = family === 'walk' ? 1.3 : family === 'cycle' ? 4.2 : 8.2
    entities.push({ type, family, route, lane, initial: 0, speed,
      appearance: type === 'person' ? PERSON_VARIANTS[(personIndex++) & 3] : null,
      side: type === 'person' && rng() < .5 ? -1 : 1, phase: rng() * Math.PI * 2 })
    return true
  }
  // Only pedestrians are placed on scenic walking paths.
  const vehicleBudget = Math.min(cap, Math.round(24 * factor))
  for (let i = 0; i < vehicleBudget && driving.length; i++) {
    const type = ['car','blueCar','bicycle','car','scooter','blueCar','bicycle','person'][i % 8]
    // Give the first few vehicles the closest road, falling back to the next
    // road when its available lane space is full.
    if (focus && i < 8) {
      for (const route of driving) if (addEntity(type, route)) break
    } else addEntity(type, driving[i % driving.length])
  }
  const walkingBudget = Math.min(cap - entities.length, Math.round(14 * factor))
  for (let i = 0; i < walkingBudget && prepared.length; i++) {
    if (focus && i < 6) {
      for (const route of prepared) if (addEntity('person', route)) break
    } else addEntity('person', prepared[i % prepared.length])
  }
  // Spread each traffic class around its route's travel cycle. Vehicles sharing
  // a lane maintain their headway instead of starting on top of one another.
  for (const { route } of prepared) for (const family of ['walk','cycle','drive']) {
    const peers = entities.filter(e => e.route === route && e.family === family)
    const margin = Math.min(4, route.length * .12)
    const cycle = route.closed ? route.length : (route.length - 2 * margin) * 2
    const shift = rng()
    peers.forEach((e,i) => { e.initial = ((i + shift) / peers.length) * cycle })
  }
  // Spread initial positions around the current street entrance. This keeps
  // the first-person view populated even when the mapped road is very long.
  if (Array.isArray(focus) && focus.length === 2 && focus.every(Number.isFinite)) {
    const occupied = []
    const radius = type => type === 'car' || type === 'blueCar' ? 2.5 : type === 'person' ? .48 : 1.05
    const dirLength = Array.isArray(focusDirection) && focusDirection.every(Number.isFinite)
      ? Math.hypot(...focusDirection) : 0
    for (const [i, e] of entities.entries()) {
      const route = e.route, nearest = nearestDistance(route, focus)
      const margin = Math.min(4, route.length * .12)
      const candidates = []
      for (const offset of [12,-12,23,-23,35,-35,48,-48,61,-61,76,-76]) {
        const distance = Math.max(margin, Math.min(route.length - margin, nearest + offset))
        for (const direction of route.closed ? [1] : (i % 2 ? [-1,1] : [1,-1])) {
          const p = sampleLifeRoute(route, distance, laneOffset(e,direction), direction)
          if (!allowed(p.x,p.z,publicKind(e.type))) continue
          if (occupied.some(o => Math.hypot(o.x-p.x,o.z-p.z) / units < o.radius + radius(e.type) + .5)) continue
          const d = Math.hypot(p.x-focus[0],p.z-focus[1]) / units
          if (d < 6) continue
          const ahead = dirLength ? ((p.x-focus[0])*focusDirection[0] + (p.z-focus[1])*focusDirection[1]) / (dirLength*units) : d
          const behindPenalty = Math.max(0, 6-ahead) * 4
          candidates.push({ distance, direction, p, score: d + behindPenalty + (direction === (i % 2 ? -1 : 1) ? 0 : 1) })
        }
      }
      candidates.sort((a,b) => a.score - b.score)
      if (candidates.length) {
        const c = candidates[0]
        e.initial = phaseAt(route,c.distance,c.direction)
        occupied.push({ ...c.p, radius: radius(e.type) })
      }
    }
  }
  if (furniture) for (const { source, route } of prepared) {
    if (source.furniture === false || (!source.pedestrianOnly && route.sidewalk < .8)) continue
    const count = Math.min(12, Math.floor(route.length / 45))
    for (let i = 1; i <= count && fixtures.length < 120; i++) {
      const type = i % 5 === 0 ? 'bin' : i % 3 === 0 || source.pedestrianOnly ? 'bench' : 'lamp'
      const offset = source.pedestrianOnly ? route.halfWidth * .82 : route.halfWidth + route.sidewalk * .78
      const p = sampleLifeRoute(route, i * route.length / (count + 1), offset * (i % 2 ? 1 : -1))
      if (allowed(p.x, p.z, type)) fixtures.push({ type, ...p })
    }
  }

  const models = makeLifeModels(), material = new T.MeshStandardMaterial({ vertexColors: true, roughness: .8, metalness: .02 })
  const groups = new Map()
  for (const type of KINDS) {
    const appearance = personKind(type)
    const count = type === 'leg' ? entities.filter(e => e.type === 'person').length * 2
      : appearance ? entities.filter(e => e.appearance === appearance).length * (type === appearance.arm ? 2 : 1)
        : [...entities, ...fixtures].filter(e => e.type === type).length
    if (!count) continue
    const mesh = new T.InstancedMesh(models[type], material, count)
    mesh.name = `街道活动 · ${appearance ? (type === appearance.arm ? 'arm' : 'person') : type}`
    if (appearance) mesh.userData.appearance = type
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(type === 'lamp' || type === 'bench' || type === 'bin' ? T.StaticDrawUsage : T.DynamicDrawUsage)
    mesh.castShadow = type !== 'leg' && type !== 'arm'
    mesh.receiveShadow = true
    root.add(mesh); groups.set(type, { mesh, index: 0 })
  }
  const dummy = new T.Object3D(), local = new T.Object3D(), matrix = new T.Matrix4()
  function put(type, x, y, z, yaw, scale, base = null) {
    const group = groups.get(type)
    if (!group) return
    if (base) {
      local.position.set(x,y,z); local.rotation.set(0,0,yaw); local.scale.setScalar(scale); local.updateMatrix()
      matrix.multiplyMatrices(base,local.matrix)
    } else {
      dummy.position.set(x,y,z); dummy.rotation.set(0,yaw,0); dummy.scale.setScalar(scale); dummy.updateMatrix()
      matrix.copy(dummy.matrix)
    }
    group.mesh.setMatrixAt(group.index++,matrix)
  }
  const base = new T.Matrix4()
  const hidden = new T.Matrix4().makeScale(0,0,0)
  function hide(type) {
    const group = groups.get(type)
    if (group) group.mesh.setMatrixAt(group.index++, hidden)
  }
  function mark() { for (const { mesh } of groups.values()) mesh.instanceMatrix.needsUpdate = true }
  const ground = (x,z,type) => {
    const y = heightAt(x,z,publicKind(type))
    return (Number.isFinite(y) ? y : 0) + .018 * units
  }
  for (const f of fixtures) {
    const yaw = Math.atan2(-f.tz, f.tx) + (f.type === 'lamp' ? Math.PI / 2 : 0)
    put(f.type,f.x,ground(f.x,f.z,f.type),f.z,yaw,units)
  }
  let enabled = true, paused = false, lastTime = 0, elapsed = 0, disposed = false, resync = false
  function update(time = 0) {
    if (disposed) return false
    const now = Number.isFinite(time) ? Math.max(0,time) : lastTime
    if (enabled && !paused && !resync) elapsed += Math.max(0,now-lastTime)
    resync = false
    lastTime = now
    if (!enabled || paused) return false
    for (const [type, group] of groups) if (!['lamp','bench','bin'].includes(type)) group.index = 0
    for (const e of entities) {
      const p = routeProgress(e.route,e.initial,elapsed,e.speed)
      const at = sampleLifeRoute(e.route,p.distance,laneOffset(e,p.direction),p.direction)
      const body = e.appearance?.body || e.type
      const limbs = e.type === 'person' ? ['leg','leg',e.appearance.arm,e.appearance.arm] : []
      if (!allowed(at.x,at.z,publicKind(e.type))) { hide(body); limbs.forEach(hide); continue }
      const y = ground(at.x,at.z,e.type), yaw = Math.atan2(-at.tz,at.tx)
      put(body,at.x,y,at.z,yaw,units)
      if (e.type === 'person') {
        dummy.position.set(at.x,y,at.z); dummy.rotation.set(0,yaw,0); dummy.scale.setScalar(units); dummy.updateMatrix(); base.copy(dummy.matrix)
        const stride = Math.sin(elapsed * 7.4 + e.phase) * .38
        for (const side of [-1,1]) put('leg',0,.89,side*.095,side*stride,1,base)
        for (const side of [-1,1]) put(e.appearance.arm,0,1.35,side*.22,-side*stride*.8,1,base)
      }
    }
    mark()
    return entities.length > 0
  }
  update(0)
  function setEnabled(value) { enabled = Boolean(value); root.visible = enabled; resync = true }
  function setPaused(value) { paused = Boolean(value); resync = true }
  function dispose() {
    if (disposed) return
    disposed = true; root.removeFromParent()
    for (const g of Object.values(models)) g.dispose()
    for (const { mesh } of groups.values()) mesh.dispose()
    material.dispose(); root.clear()
  }
  if (scene) scene.add(root)
  return { root, update, dispose, setEnabled, setPaused,
    get animated() { return !disposed && enabled && !paused && entities.length > 0 },
    get entities() { return entities.length }, get routes() { return prepared.length } }
}

export { prepareLifeRoute, sampleLifeRoute, routeProgress }
