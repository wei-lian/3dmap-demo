import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Group, Raycaster, Vector3 } from 'three'
import { cityBlocks } from '../src/views/shaoxing/city-blocks.js'
import { reserved } from '../src/views/shaoxing/local-sites.js'
import { campus, districts, modelFor, panoramas, places, project } from '../src/views/shaoxing/places.js'
import { release } from '../src/views/shaoxing/viewer.js'
import { walkGround } from '../src/views/shaoxing/walk-ground.js'
import { oldWalk } from '../src/views/shaoxing/models/old-walk.js'
import { gardenWalk } from '../src/views/shaoxing/models/garden-walk.js'
import { townWalk } from '../src/views/shaoxing/models/town-walk.js'
import { buildStreet } from '../src/views/shaoxing/street.js'

const asset = name => readFileSync(new URL('../public/shaoxing/' + name, import.meta.url))
const city = JSON.parse(asset('city.json'))
const near = (n, expected, tolerance) => assert.ok(Math.abs(n - expected) < tolerance, n + ' ≈ ' + expected)

// 城市投影用千米，JSON 中的坐标以米为单位。
function contains(place, ring) {
  const [x, z] = project(place).map(v => v * 1000)
  let inside = false
  for (let i = 2; i < ring.length; i += 2) {
    const x0 = ring[i-2], z0 = ring[i-1], x1 = ring[i], z1 = ring[i+1]
    if ((z0 > z) !== (z1 > z) && x < x0 + (x1 - x0) * (z - z0) / (z1 - z0)) inside = !inside
  }
  return inside
}

test('绍兴市界覆盖六区县市、校园和各景区，路网保留主要街道名称', () => {
  assert.equal(districts.length, 6)
  assert.deepEqual(Object.keys(city.districts).sort(), districts.map(d => d.name).sort())
  for (const ring of [city.outline, ...Object.values(city.districts).flat()]) {
    assert.ok(ring.length >= 8 && ring.length % 2 === 0 && ring.every(Number.isFinite))
    assert.deepEqual(ring.slice(0, 2), ring.slice(-2))
  }
  for (const p of [...districts, ...places, campus]) {
    assert.ok(contains(p, city.outline), p.name)
    assert.ok(city.districts[p.area ?? p.name].some(ring => contains(p, ring)), p.name)
  }
  for (const lines of [city.roads, city.streams, city.names]) {
    assert.ok(lines.length && lines.every(line => line.at(-1).length >= 4 && line.at(-1).every(Number.isFinite)))
  }
  const roads = new Set(city.names.map(([name]) => name))
  for (const name of ['鲁迅中路', '八字桥直街', '金柯桥大道', '安昌路', '绍诸高速']) assert.ok(roads.has(name), name)
})

test('地形三角网向上且面积与行政轮廓一致，高程栅格覆盖平原和山地', () => {
  const buf = asset('surface.bin')
  const vertices = buf.readUInt32LE(0), faces = buf.readUInt32LE(4)
  assert.ok(vertices > 0 && faces > 0)
  assert.equal(buf.length, 8 + vertices * 8 + faces * 12)
  const points = new Float32Array(buf.buffer, buf.byteOffset + 8, vertices * 2)
  const indices = new Uint32Array(buf.buffer, buf.byteOffset + 8 + vertices * 8, faces * 3)
  assert.ok(points.every(n => Math.abs(n) <= 72) && indices.every(i => i < vertices))
  let area = 0, outlineArea = 0
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i]*2, b = indices[i+1]*2, c = indices[i+2]*2
    const up = (points[b+1]-points[a+1])*(points[c]-points[a]) - (points[b]-points[a])*(points[c+1]-points[a+1])
    assert.ok(up > 0, '反向或退化的地形三角面')
    area += up / 2
  }
  const r = city.outline
  for (let i = 2; i < r.length; i += 2) outlineArea += (r[i-2]*r[i+1] - r[i]*r[i-1]) / 2e6
  near(area, Math.abs(outlineArea), .5)
  const elevation = asset('height.bin')
  assert.equal(elevation.length, 385 * 385 * 2)
  const heights = new Uint16Array(elevation.buffer, elevation.byteOffset, 385 * 385)
  assert.ok(heights.some(h => h < 20) && heights.some(h => h > 900) && heights.every(h => h < 2000))
})

test('全景直达对应场景，景区编号与全景引用有效', async () => {
  assert.equal(new Set(places.map(p => p.id)).size, places.length)
  assert.ok(places.length >= 17)
  assert.equal(new Set(panoramas.map(p => p.id)).size, panoramas.length)
  for (const {id, href} of panoramas) {
    const url = new URL(href)
    assert.equal(url.origin + url.pathname, 'https://www.720yun.com/t/53akuypyd2h')
    assert.equal(url.searchParams.get('scene_id'), String(id))
  }
  for (const p of places) {
    assert.ok(p.description && p.precision && p.pano.every(view => panoramas.includes(view)), p.name)
    if (['luxun','anchang','keqiao'].includes(p.id)) assert.ok(p.pano.some(v => v.name === p.name))
  }
  await assert.rejects(modelFor('unknown-site'), RangeError)
})

test('站点和地标位于所属区县，街坊给每个实景模型保留位置', () => {
  const points=JSON.parse(asset('locations.json'))
  for (const p of points) assert.ok(city.districts[p.area].some(r=>contains(p,r)),p.name)
  for (const name of ['绍兴北站','绍兴站','绍兴博物馆']) assert.ok(points.some(p=>p.name===name))
  for (const p of places) assert.ok(reserved(...project(p)),p.name)
  assert.equal(reserved(0,0),false)
})

test('城区缩放按需创建建筑，离开时释放实例', () => {
  const data=asset('blocks.bin')
  const blocks=cityBlocks(JSON.parse(asset('buildings.json')),()=>0,
    data.buffer.slice(data.byteOffset,data.byteOffset+data.length))
  const [x,z]=project(campus)
  for(let frame=0;blocks.update(x,z,8)&&frame<1000;frame++);
  assert.ok(blocks.root instanceof Group && blocks.root.visible)
  let count=0
  blocks.root.traverse(m=>{if(m.isInstancedMesh)count+=m.count})
  assert.ok(count>0)
  blocks.update(x,z,50)
  assert.ok(blocks.root.visible)
  const skyline=blocks.root.getObjectByName('市域建筑远景')
  assert.ok(skyline.visible && skyline.children.some(g=>g.visible))
  assert.ok(skyline.children.some(g=>g.children[0].count>0))
  blocks.root.visible=false
  blocks.dispose()
  assert.equal(blocks.root.children.length,0)
})

function checkScale(id, root, views) {
  // 在桥下实测模型几何，避开栏杆，不依赖网格拆分方式或面数。
  function cast(origin, direction) {
    const ray = new Raycaster(root.localToWorld(new Vector3(...origin)), new Vector3(...direction).transformDirection(root.matrixWorld))
    return ray.intersectObject(root)[0]?.distance
  }
  if (id === 'bazi') {
    for (const s of [-1, 1]) {
      near(cast([0,.1,0], [s,0,0]), 2.25, .02)
      near(cast([0,4.23,s*3], [0,0,-s]), 3 - 3.2/2, .02)
    }
    near(cast([2.2,.2,0], [0,1,0]) + .2, 4, .02)
  }
  if (id === 'keqiao') near(cast([12,.1,0], [0,1,0]) + .1, 4.93, .03)
  if (id === 'luxun') {
    const target = name => new Vector3(...views.find(v => v.name === name).target)
    const home = target('周家新台门')
    assert.ok(target('百草园').z < home.z && target('三味书屋').z > home.z)
    near(target('三味书屋').x - home.x, 75, 6)
  }
}

const entrances={...oldWalk,...townWalk,...gardenWalk}
function checkEntrances(ground,list,name) {
  assert.ok(list.length>=3,name)
  for(const [label,x,y,z,a,b,c] of list){
    const p=ground.stand(x,z,y)
    assert.ok(p,name+' · '+label)
    near(p.y,y,.1)
    const span=Math.hypot(a-x,c-z)
    assert.ok(span>0&&Number.isFinite(b))
    const next=ground.advance(p,(a-x)/span,(c-z)/span)
    assert.ok(Math.hypot(next.x-x,next.z-z)>.5,label+' 前方应有步行空间')
  }
}
function checkPassages(ground,id) {
  function move(x,y,z,dx,dz){
    const start=ground.stand(x,z,y)
    assert.ok(start)
    return ground.advance(start,dx,dz)
  }
  if(id==='bazi'){
    near(move(-24,1.17,-.43,27,0).y,4.46,.03)
    near(move(-4.6,1.17,21,0,-21).y,4.46,.03)
    assert.ok(move(-8,1.17,-13,10,0).x<-3.5,'临水止步')
  }
  if(id==='luxun'){
    const wall=move(115,1.17,27,-23,0)
    assert.ok(wall.x>101.26&&wall.x<102,'不得穿过景墙')
    near(move(133,1.17,27.2,-3,0).x,130,.01)
  }
  if(id==='keqiao')near(move(12,1,15,0,-30).z,-15,.1)
  if(id==='shenyuan')near(move(1,.89,13,0,-25).z,-12,.1)
  if(id==='qian'){
    near(move(-54,.89,.2,110,0).x,56,.1)
    assert.ok(move(.4,.88,.21,0,10).z<1,'不落入运河')
  }
  if(id==='dafu')near(move(0,.895,33,0,-50).z,-17,.1)
}

test('按地图道路生成市街步行场景，中心对应原始路段',()=>{
  const homes=JSON.parse(asset('buildings.json'))
  const data=asset('blocks.bin')
  for(const name of ['鲁迅中路','金柯桥大道','安昌路']){
    const lines=city.names.filter(row=>row[0]===name)
    const paths=lines.map(row=>row[2])
    const {root,center,stops}=buildStreet({name,rank:lines[0][1],paths,x:paths[0][0]/1000,z:paths[0][1]/1000},
      city,homes,data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength))
    try{
      assert.ok(center.length===2&&center.every(Number.isFinite))
      assert.ok(Math.hypot(center[0]-paths[0][0]/1000,center[1]-paths[0][1]/1000)<.25)
      checkEntrances(walkGround(root),stops,name)
    }finally{release(root)}
  }
})

// 遵循网页一次只加载一处的策略，释放材质和几何后再构建下一景。
for (const {id, name} of places) test(name + '的立体模型与近观机位', async () => {
  const {root, views} = await modelFor(id)
  try {
    const bounds = new Box3().setFromObject(root)
    const size = bounds.getSize(new Vector3())
    assert.ok(size.x > 10 && size.y > 3 && size.z > 10)
    root.traverse(o => {
      if (!o.isMesh) return
      const {position, normal, color} = o.geometry.attributes
      assert.ok(position.count >= 3 && normal.count === position.count && color.count === position.count, o.name)
      for (const attr of [position, normal, color]) assert.ok(attr.array.every(Number.isFinite), o.name)
    })
    assert.ok(views.length >= 2)
    for (const {name, target, dir, distance} of views) {
      assert.ok(name && bounds.containsPoint(new Vector3(...target)), name)
      assert.ok(dir.length === 3 && dir.every(Number.isFinite) && dir[1] > 0 && Math.hypot(...dir) > 0, name)
      assert.ok(distance > 1.5 && distance < 1600, name)
    }
    checkScale(id, root, views)
    const ground=walkGround(root)
    checkEntrances(ground,entrances[id],name)
    checkPassages(ground,id)
  } finally {
    release(root)
    root.clear()
  }
})
