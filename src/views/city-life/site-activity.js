import * as T from 'three'
import { createCityLife } from './city-life.js'
import { furniturePrototype } from './street-furniture.js'

// Check the authored walking surface before placing visitors around a site.
// Routes stay on the same level and avoid walls, water and openings.
function visitorRoutes(stops, ground) {
  const routes = [], samples = [], seats = []
  for (const stop of stops || []) {
    const [,x,y,z,tx,,tz] = stop
    const angle = Math.atan2(tz-z,tx-x) + Math.PI / 2
    for (const turn of [0, Math.PI, Math.PI/2, -Math.PI/2, Math.PI/4, -Math.PI/4]) {
      const ux = Math.cos(angle+turn), uz = Math.sin(angle+turn)
      const points = [], local = []
      let level = y
      for (let d = 0; d <= 20; d += 2) {
        const a = x + ux*d, b = z + uz*d
        const at = ground.stand(a,b,level)
        const left = ground.stand(a-uz*.65,b+ux*.65,level)
        const right = ground.stand(a+uz*.65,b-ux*.65,level)
        if (!at || !left || !right || Math.abs(left.y-at.y)>.34 || Math.abs(right.y-at.y)>.34) break
        level = at.y
        points.push([a,b]); local.push(at)
      }
      if (points.length < 8) continue
      if (routes.some(r => Math.hypot(r.points[0][0]-x,r.points[0][1]-z)<5)) break
      routes.push({ points, halfWidth: 1.4, sidewalk: 1, pedestrianOnly: true, furniture: false })
      samples.push(...local)
      const bx = x+ux*6-uz*2.4, bz = z+uz*6+ux*2.4
      const seat = ground.stand(bx,bz,y)
      if (seat) seats.push({ ...seat, yaw: Math.atan2(-uz,ux) })
      break
    }
  }
  return { routes, samples, seats }
}

export function activityOnPaths(stops, ground) {
  if (!stops?.length) return null
  const { routes, samples, seats } = visitorRoutes(stops, ground)
  if (!routes.length) return null
  function heightAt(x,z) {
    let best = Infinity, y = samples[0].y
    for (const p of samples) {
      const d = (p.x-x)**2 + (p.z-z)**2
      if (d < best) { best = d; y = p.y }
    }
    return y
  }
  const life = createCityLife({ routes, heightAt, density: .45, maxEntities: 14, furniture: false })
  const root = new T.Group()
  root.name = '景区访客与设施'
  root.add(life.root)
  const fixtures = []
  for (const kind of ['bench','bin']) {
    const list = seats.filter((_,i) => kind === 'bench' ? i%2 === 0 : i%2 === 1)
    if (!list.length) continue
    const mesh = new T.InstancedMesh(furniturePrototype(kind), new T.MeshStandardMaterial({ vertexColors:true, roughness:.85 }), list.length)
    const matrix = new T.Matrix4()
    for (const [i,p] of list.entries()) mesh.setMatrixAt(i,matrix.makeRotationY(p.yaw).setPosition(p.x,p.y+.018,p.z))
    mesh.instanceMatrix.needsUpdate = true
    root.add(mesh); fixtures.push(mesh)
  }
  let last, elapsed = 0
  return { root, update(time, paused = false) {
    if (last !== undefined && !paused) elapsed += Math.min(.1,Math.max(0,time-last))
    last = time
    life.update(elapsed)
  }, dispose() {
    life.dispose()
    for (const mesh of fixtures) { mesh.geometry.dispose(); mesh.material.dispose(); mesh.dispose() }
    root.removeFromParent()
  } }
}
