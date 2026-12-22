import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Box3, Group, Matrix4, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { campusKitUrl, nanshanKitUrl, parseCampusKit } from '../src/views/campus/blender-kit.js'
import kitSizes from '../src/views/campus/kit-sizes.json' with { type:'json' }
import { campusNames, getCampus, roadWidth } from '../src/views/campus/campus-data.js'
import { createPedestrian, model } from '../src/views/campus/models.js'
import { district } from '../src/views/campus/district.js'
import { approach, gateRoad, townPlan } from '../src/views/campus/district-layout.js'
import { plotHouse, roadSurface, streetscape } from '../src/views/campus/site-plan.js'
import { planTraffic, traffic, walkOnSidewalk } from '../src/views/campus/scene.js'
import { humanScale } from '../src/views/campus/nanshan/grounds.js'

const bytes = await readFile(campusKitUrl)
const kit = await parseCampusKit(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
const siteBytes = await readFile(nanshanKitUrl)
const siteKit = await parseCampusKit(siteBytes.buffer.slice(siteBytes.byteOffset,siteBytes.byteOffset+siteBytes.byteLength))
const campus = getCampus('nanshan')
after(() => kit.dispose())
after(() => siteKit.dispose())

test('真实 GLB 在各校区按楼宇占地缩放，保留状态色、楼层设备和射线拾取', () => {
  assert.equal(siteKit.nanshan,true)
  assert.equal(kit.nanshan,false)
  for (const key of Object.keys(campusNames)) {
    const parent = new Group()
    const library = key==='nanshan'?siteKit:kit
    const buildings = getCampus(key).buildings.map(b => model(b, parent, library))
    assert.equal(buildings.length, 8)
    assert.equal(buildings.flatMap(m => m.machines).length, 72)
    parent.updateMatrixWorld()
    for (const { b, root, shell, accent, decks, top } of buildings) {
      assert.deepEqual(root.position.toArray(), [b.x, 0, b.center])
      assert.equal(decks.length, b.floors)
      assert.ok(shell.children.some(m => m.material === accent))
      assert.ok(top > b.height)
      for (const mesh of shell.children) {
        assert.equal(mesh.scale.x, key==='nanshan'?1:b.w / kitSizes[b.id][0])
        assert.equal(mesh.scale.z, key==='nanshan'?1:b.d / kitSizes[b.id][1])
      }
      const ray = new Raycaster(new Vector3(b.x, top + 10, b.center), new Vector3(0, -1, 0))
      assert.ok(ray.intersectObject(shell).length, key + '/' + b.id)
    }
    const window = buildings[0].shell.children.find(m => m.name.endsWith(' · light')).material
    const night = window.color.clone()
    library.daylight(true)
    assert.ok(!night.equals(window.color))
    library.daylight(false)
    assert.ok(night.equals(window.color))
  }
})

test('三名学生的 13 个关节按名称绑定，每种步态在 96 个时刻都有支撑脚贴地', () => {
  const box = new Box3()
  for (let i = 0; i < 3; i++) {
    const { root, walk } = createPedestrian(i, kit)
    const joints = new Map()
    root.traverse(p => {
      if (p.userData.joint) joints.set(p.userData.joint, p)
    })
    assert.equal(joints.size, 13)
    assert.equal(joints.get('shoeR').parent, joints.get('shinR'))
    assert.equal(joints.get('forearmL').parent, joints.get('armL'))
    assert.equal(joints.get('shoeR').geometry, joints.get('shoeL').geometry)
    let lift = 0
    for (let frame = 0; frame < 96; frame++) {
      walk(frame / 96)
      root.updateMatrixWorld()
      const left = box.setFromObject(joints.get('shoeL'), true).min.y
      const right = box.setFromObject(joints.get('shoeR'), true).min.y
      assert.ok(Math.abs(Math.min(left, right)) < .001)
      lift = Math.max(lift, left, right)
    }
    assert.ok(lift > .3)
  }
})

test('行人在铺装上转身，方向连续，支撑鞋底接地', () => {
  const actors = new Group()
  const {walkways}=streetscape(campus)
  const paths=planTraffic(campus.streets,{walkways})
  const step = traffic(actors, new Group(), campus.streets, kit,walkways)
  assert.equal(actors.children.length, 3)
  step(0)
  const previous = actors.children.map(a => a.position.clone())
  const start = actors.children.map(a => a.rotation.y)
  const box=new Box3()
  for (let frame = 1; frame < 3600; frame++) {
    step(frame / 60)
    actors.children.forEach((a, i) => {
      const delta = a.position.clone().sub(previous[i])
      assert.ok(delta.length() > .074 && delta.length() < .082)
      assert.ok(delta.normalize().dot(new Vector3(Math.cos(a.rotation.y), 0, -Math.sin(a.rotation.y))) > .995)
      assert.equal(a.position.y, paths[i].walkway.y)
      if(frame%120===0){
        a.updateMatrixWorld(true)
        const shoes=[]
        a.traverse(o=>{if(o.userData.joint?.startsWith('shoe'))shoes.push(box.setFromObject(o,true).min.y)})
        assert.ok(Math.abs(Math.min(...shoes)-a.position.y)<.015,'支撑鞋底离地')
      }
      previous[i].copy(a.position)
    })
  }
  assert.ok(actors.children.every((a, i) => a.rotation.y - start[i] < -3))
})

for(const [size,library] of [[1,kit],[humanScale,siteKit]])test('转身时支撑脚锁地，膝盖保持分离 · 尺度 '+size, () => {
  const way=planTraffic(campus.streets,{walkways:streetscape(campus).walkways})[2].walkway
  const sample=d=>walkOnSidewalk(way,d)
  const sole=new Vector3(.235,-.4,0)
  for(let i=0;i<3;i++){
    const {root,walk}=createPedestrian(i,library,size), joints=new Map()
    root.traverse(o=>{if(o.userData.joint)joints.set(o.userData.joint,o)})
    const scale=root.scale.x, gait={travel:0,sample}, previous=new Map()
    let locked=0
    const speed=4.65*size
    const samples=Math.ceil(120*(2.8/speed+2))
    for(let frame=0;frame<samples;frame++){
      gait.travel=way.end-way.start-1.6-1+frame*speed/120
      const p=sample(gait.travel)
      root.position.set(p.x,p.y,p.z);root.rotation.y=p.heading
      walk(frame/120,speed,gait);root.updateMatrixWorld(true)
      const left=joints.get('shinL').getWorldPosition(new Vector3())
      const right=joints.get('shinR').getWorldPosition(new Vector3())
      assert.ok(left.distanceTo(right)>.8*size,'膝部相互穿插')
      for(const side of ['L','R']){
        const cycle=((gait.travel/(4.4*scale)+i*.377+(side==='R'?.5:0))%1+1)%1
        const point=sole.clone().applyMatrix4(joints.get('shoe'+side).matrixWorld)
        if(cycle>.02&&cycle<.52){
          assert.ok(Math.abs(point.y-p.y)<.001,'支撑鞋底离地')
          const last=previous.get(side)
          if(last){assert.ok(point.distanceTo(last)<.0001,'支撑脚滑动');locked++}
          previous.set(side,point)
        }else previous.delete(side)
      }
    }
    assert.ok(locked>samples*.62)
  }
})

test('四种住宅可复现，斜地块容纳完整屋檐及阳台，楼间树干与街道错开', () => {
  const { lots, roads } = townPlan(campus)
  const seed = campus.name.charCodeAt(0)
  const styles = new Set()
  for (const lot of lots.filter(l => l.radius < 1120)) for (const plot of lot.plots) {
    const h = plotHouse(lot, plot, seed)
    assert.deepEqual(h, plotHouse(lot, plot, seed))
    styles.add(h.name)
    const c = Math.cos(h.angle), s = Math.sin(h.angle)
    for (const u of [-33 * h.sx, 33 * h.sx]) for (const v of [-19 * h.sz, 19 * h.sz]) {
      const x = h.x + u * c + v * s, z = h.z - u * s + v * c
      plot.site.forEach(([a, b], i) => {
        const [p, q] = plot.site[(i + 1) % 4]
        assert.ok((p - a) * (z - b) - (q - b) * (x - a) >= -1e-6)
      })
    }
  }
  assert.deepEqual(styles, new Set(['courtyard', 'shop', 'residence', 'tower']))
  for (const name of styles) {
    const root = new Group()
    kit.place(root, [{name, x: 0, z: 0}])
    const { min, max } = new Box3().setFromObject(root)
    assert.ok(min.x >= -33 && max.x <= 33 && min.z >= -19 && max.z <= 19)
  }
  let items
  const ctx = district(campus, { place(_, placements) { items = placements } })
  const trees = items.filter(t => t.name === 'grove')
  const houses = items.filter(t => styles.has(t.name))
  assert.ok(houses.length > 150 && trees.length > 1000)
  const ways = roads.map(({a, b, main}) => [a, b, main ? 31 : 18])
  for (const path of approach(campus)) {
    path.slice(1).forEach((b, i) => ways.push([path[i], b, path === gateRoad ? 24 : 14]))
  }
  for (const [a, b] of campus.streets) ways.push([a, b, roadWidth])
  for (const {x, z} of trees) {
    for (const [[a, b], [u, v], width] of ways) {
      const dx = u - a, dz = v - b
      const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)))
      const dist2 = (x - a - dx * t) ** 2 + (z - b - dz * t) ** 2
      assert.ok(dist2 > (width / 2) ** 2)
    }
    for (const h of houses) {
      const dx = x - h.x, dz = z - h.z, c = Math.cos(h.angle), s = Math.sin(h.angle)
      assert.ok(Math.abs(dx * c - dz * s) >= 33 * h.sx || Math.abs(dx * s + dz * c) >= 19 * h.sz)
    }
  }
  ctx.dispose()
})

test('路灯、长椅、垃圾箱和花箱的落点有连续人行道支撑', () => {
  const { props, strips, lamps } = streetscape(campus)
  const paved = strips.filter(s => s.h === .96)
  const paint = strips.filter(s => s.h === 0)
  assert.ok(paint.length > 0 && paint.every(p => p.y > roadSurface && p.y - roadSurface < .02))
  assert.ok(paved.every(p=>p.y-p.h/2<1.175),'铺装底部应嵌入路基')
  assert.equal(lamps.length, props.filter(p => p.name === 'lantern').length)
  assert.equal(new Set(props.map(p => p.name)).size, 4)
  for (const p of props) {
    assert.ok(paved.some(s => {
      const dx = p.x - s.x, dz = p.z - s.z, c = Math.cos(s.angle), t = Math.sin(s.angle)
      return Math.abs(dx * c - dz * t) < (s.w + .18) / 2 && Math.abs(dx * t + dz * c) < s.d / 2
    }), p.name + ' at ' + p.x + ',' + p.z)
  }
})

test('街区回收时释放实例，材质与共享网格只在卸载资产库时释放一次', async () => {
  const local = await parseCampusKit(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
  const scene = district(campus, local)
  const group = scene.root.getObjectByName('grove · stone')
  const calls = { instance: 0, geo: 0, mat: 0 }
  group.addEventListener('dispose', () => calls.instance++)
  group.geometry.addEventListener('dispose', () => calls.geo++)
  group.material.addEventListener('dispose', () => calls.mat++)
  scene.dispose()
  assert.deepEqual(calls, { instance: 1, geo: 0, mat: 0 })
  local.dispose()
  assert.deepEqual(calls, { instance: 1, geo: 1, mat: 1 })
})

test('南山外墙和树冠的贴图按类复用、随模型库释放，原校区保持原材质', async()=>{
  const local=await parseCampusKit(siteBytes.buffer.slice(siteBytes.byteOffset,siteBytes.byteOffset+siteBytes.byteLength))
  const group=new Group(), original=new Group()
  const placements=['academic','residential','camphor','grove'].map(name=>({name,x:0,z:0}))
  local.place(group,placements)
  kit.place(original,placements.slice(2))
  const part=name=>group.getObjectByName(name+' · stone')
  const trees=part('camphor').material.map,stone=part('academic').material.map
  assert.ok(stone&&trees&&stone!==trees)
  assert.equal(trees,part('grove_far').material.map)
  assert.equal(stone,part('residential').material.map)
  assert.equal(original.getObjectByName('grove · stone').material.map,null)
  for(const mesh of group.children.filter(m=>m.material.map)){
    const {position,normal,uv}=mesh.geometry.attributes
    assert.equal(uv.count,position.count)
    assert.ok(uv.array.every(Number.isFinite))
    assert.ok(normal.array.every(Number.isFinite))
  }
  const calls=[0,0]
  for(const [index,map] of [trees,stone].entries())map.addEventListener('dispose',()=>calls[index]++)
  for(const mesh of [...group.children,...original.children])mesh.dispose()
  assert.deepEqual(calls,[0,0])
  local.dispose()
  assert.deepEqual(calls,[1,1])
})

test('八类远景替身保持原位，视锥外隐藏，切换时不会重复显示', () => {
  const root = new Group()
  const names = ['camphor','ginkgo','cedar','grove','lantern','bench','planter','bin']
  kit.place(root, names.map(name => ({name, x: 3, z: 0, angle: .55})), false)
  const camera = new PerspectiveCamera(45, 1, 1, 10000)
  function update(z) {
    camera.position.set(3, 7, z)
    camera.updateMatrixWorld()
    kit.update(camera, 760)
  }
  for (const name of names) {
    const near = root.getObjectByName(name + ' · stone')
    const far = root.getObjectByName(name + '_far · stone')
    update(58)
    assert.deepEqual([near.count, far.count], [1, 0])
    const pose = new Matrix4(), proxy = new Matrix4()
    near.getMatrixAt(0, pose)
    update(2400)
    assert.deepEqual([near.count, far.count], [0, 1])
    far.getMatrixAt(0, proxy)
    assert.deepEqual(pose, proxy)
    assert.ok(far.geometry.index.count < near.geometry.index.count)
    update(-100)
    assert.deepEqual([near.count, far.count], [0, 0])
  }
})
