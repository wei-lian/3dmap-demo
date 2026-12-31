import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { nearestWalkStreet } from '../src/views/nanchang/walk-surface.js'
import { createNanchangStreetScene } from '../src/views/nanchang/street-scene.js'
import { planActivity } from '../src/views/city-life/plan-activity.js'

test('八一大道入口前方有行人与各类车辆', () => {
  const read = name => readFileSync(new URL(`../public/nanchang/${name}`, import.meta.url))
  const cityData = JSON.parse(read('city.json'))
  const road = nearestWalkStreet(cityData.names, 90.7, 80.3, '八一大道')
  const scene = createNanchangStreetScene({ road, cityData, buildings: JSON.parse(read('buildings.json')),
    blocks: read('blocks.bin'), plots: JSON.parse(read('landuse.json')) })
  const x = road.x - road.tz * (road.halfWidth + .15)
  const z = road.z + road.tx * (road.halfWidth + .15)
  const focus = scene.toLocal(x,z)
  const direction = [road.x + road.tx * 3 - x, road.z + road.tz * 3 - z]
  const length = Math.hypot(...direction)
  const activity = planActivity(scene.root.userData.landscape.plan, undefined, { focus: [focus.x,focus.z], direction })
  const found = new Set()
  activity.root.traverse(mesh => {
    if (!mesh.isInstancedMesh || !['car','blueCar','bicycle','scooter','person'].some(k => mesh.name === `街道活动 · ${k}`)) return
    const a = mesh.instanceMatrix.array
    for (let i=0; i<mesh.count; i++) {
      const dx = a[i*16+12] - focus.x, dz = a[i*16+14] - focus.z, distance = Math.hypot(dx,dz)
      const ahead = (dx*direction[0] + dz*direction[1]) / length
      if (distance >= 6 && distance < 60 && ahead > distance * .5) found.add(mesh.name)
    }
  })
  for (const kind of ['car','bicycle','scooter','person']) assert.ok(found.has(`街道活动 · ${kind}`), kind)
  activity.dispose()
})
