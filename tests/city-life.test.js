import test from 'node:test'
import assert from 'node:assert/strict'
import { createCityLife, prepareLifeRoute, sampleLifeRoute, routeProgress } from '../src/views/city-life/city-life.js'
import { planActivity } from '../src/views/city-life/plan-activity.js'
import * as T from 'three'

test('routes retain metre distances at either scene scale and sample offsets', () => {
  const route = prepareLifeRoute({ points: [[0,0],[10,0],[10,10]], halfWidth: 4 }, .1)
  assert.equal(route.length, 200)
  const p = sampleLifeRoute(route, 150, 2)
  assert.deepEqual([p.x,p.z,p.tx,p.tz], [9.8,5,0,1])
  const reverse = sampleLifeRoute(route, 150, 2, -1)
  assert.deepEqual([reverse.x,reverse.z,reverse.tx,reverse.tz], [10.2,5,0,-1])
  assert.equal(prepareLifeRoute({ points: [[0,0],[0,0]] }), null)
  assert.equal(routeProgress(route, 0, 50, 1).direction, 1)
  assert.equal(routeProgress(route, 0, 250, 1).direction, -1)
})

test('street activity uses instanced meshes and limits scenic paths to walkers', () => {
  const kinds = new Set()
  const life = createCityLife({ routes: [{ points: [[0,0],[150,0]], pedestrianOnly: true }],
    heightAt: (_x,_z,kind) => { kinds.add(kind); return 3 }, seed: 4 })
  assert.ok(life.entities > 0)
  assert.equal(life.animated, true)
  assert.equal(life.update(2), true)
  assert.ok([...kinds].every(kind => ['person','bench','bin'].includes(kind)))
  assert.ok(life.root.children.every(mesh => mesh.isInstancedMesh))
  const before = life.root.children.map(mesh => [...mesh.instanceMatrix.array])
  life.setPaused(true)
  assert.equal(life.animated, false)
  assert.equal(life.update(3), false)
  life.setPaused(false)
  assert.equal(life.update(103), true)
  assert.deepEqual(life.root.children.map(mesh => [...mesh.instanceMatrix.array]), before)
  life.setEnabled(false)
  assert.equal(life.root.visible, false)
  life.dispose()
  assert.equal(life.root.children.length, 0)
})

test('driving routes create all vehicle classes and respect ground callbacks', () => {
  const kinds = new Set()
  const life = createCityLife({ routes: [{ points: [[0,0],[300,0]], halfWidth: 6 }],
    heightAt: (_x,_z,kind) => { kinds.add(kind); return 0 }, density: 1 })
  assert.ok(['car','bicycle','scooter','person','lamp'].every(kind => kinds.has(kind)))
  life.dispose()
})

test('walkers stay on their sidewalk when turning around', () => {
  const life = createCityLife({ routes: [{ points: [[0,0],[40,0]], halfWidth: 5, sidewalk: 2 }],
    density: .5, furniture: false, focus: [0,0] })
  const people = life.root.children.find(mesh => mesh.name === '街道活动 · person')
  const sides = () => Array.from({ length: people.count }, (_, i) => Math.sign(people.instanceMatrix.array[i*16+14]))
  const initial = sides()
  for (let t = 1; t < 100; t++) { life.update(t); assert.deepEqual(sides(), initial) }
  life.dispose()
})

test('focused activity starts near the entrance without placing actors at the camera', () => {
  const life = createCityLife({ routes: [{ points: [[-300,0],[300,0]], halfWidth: 6 }],
    furniture: false, focus: [0,0] })
  const moving = life.root.children.filter(mesh => ['car','blueCar','bicycle','scooter','person'].some(k => mesh.name === `街道活动 · ${k}`))
  let nearby = 0
  for (const mesh of moving) for (let i=0; i<mesh.count; i++) {
    const a = mesh.instanceMatrix.array, d = Math.hypot(a[i*16+12],a[i*16+14])
    assert.ok(d >= 6)
    if (d < 50) nearby++
  }
  assert.ok(nearby >= 5)
  assert.ok(moving.some(mesh => mesh.name === '街道活动 · scooter'))
  life.dispose()
})

test('district activity includes street lamps and avoids water', () => {
  const street = { ax:-150, az:0, bx:150, bz:0, rank:3, half:5, length:300,
    active:true, distance: () => 0 }
  const activity = planActivity({ x:0, z:0, streets:[street], sites:[], wet: x => x > 80 })
  const meshes = []
  activity.root.traverse(node => { if (node.isInstancedMesh) meshes.push(node) })
  assert.ok(meshes.some(mesh => mesh.name === '街边设施 · lamp'))
  for (const mesh of meshes.filter(m => m.name.startsWith('街道活动 · '))) {
    const a = mesh.instanceMatrix.array
    for (let i=0; i<mesh.count; i++) assert.ok(a[i*16+12] <= 80)
  }
  activity.update(1)
  activity.dispose()
})

test('pedestrian batches vary clothing and retain the same skin colour', () => {
  const life = createCityLife({ routes: [{ points: [[0,0],[200,0]], pedestrianOnly: true }], furniture: false })
  const bodies = life.root.children.filter(mesh => mesh.name === '街道活动 · person')
  const arms = life.root.children.filter(mesh => mesh.name === '街道活动 · arm')
  assert.equal(bodies.length, 4)
  assert.equal(arms.length, 4)
  const shirtColours = bodies.map(mesh => Array.from(mesh.geometry.getAttribute('color').array.slice(0,3)).join(','))
  assert.equal(new Set(shirtColours).size, 4)
  const skin = new T.Color(0xc99e80).toArray()
  for (const mesh of bodies) {
    const colors = mesh.geometry.getAttribute('color')
    assert.ok(Array.from({ length: colors.count }, (_,i) => [colors.getX(i),colors.getY(i),colors.getZ(i)])
      .some(c => c.every((v,i) => Math.abs(v-skin[i]) < 1e-6)))
  }
  life.dispose()
})
