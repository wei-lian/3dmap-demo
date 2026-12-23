import test from 'node:test'
import assert from 'node:assert/strict'
import { BufferGeometry, Float32BufferAttribute, Group, Mesh, PerspectiveCamera, Vector3 } from 'three'
import { campusNames, getCampus } from '../src/views/campus/campus-data.js'
import { landscape } from '../src/views/campus/models.js'
import { point, unit, offset, gateArc } from '../src/views/campus/nanshan/buildings.js'
import { createGround, gatePoint } from '../src/views/campus/roam/ground.js'
import { facing, motionVector, stopsFor, streetHere, streetStart } from '../src/views/campus/roam/places.js'
import { signPlan } from '../src/views/campus/roam/signs.js'
import { distantCrowd } from '../src/views/campus/roam/crowd.js'
import { extraWalks } from '../src/views/campus/roam/classmates.js'
import { planTraffic, walkOnSidewalk } from '../src/views/campus/scene.js'
import { walkingVisibility } from '../src/views/campus/roam/visibility.js'
import { streetIndex } from '../src/views/campus/navigation/streets.js'

function campusGround(campus){
  const site=landscape(new Group(),campus)
  return {site,ground:createGround(campus,{...site,signs:signPlan(campus)})}
}
const campus=getCampus('nanshan')
const {site,ground}=campusGround(campus)
const near=(a,b,tolerance=1e-5)=>assert.ok(Math.abs(a-b)<tolerance,a+' ≠ '+b)

test('六校区起点和南山全部快捷地点均落在可行走区域，起步三米没有障碍',()=>{
  assert.equal(stopsFor(campus).length,12)
  for(const key of Object.keys(campusNames)){
    const c=getCampus(key),g=key==='nanshan'?ground:campusGround(c).ground
    for(const [id,,pt,target] of [...stopsFor(c),stopsFor(c,true)[0]]){
      const p=g.stand(...pt)
      assert.ok(p,key+' '+id)
      const [x,z]=motionVector(facing(pt,target),1,0)
      const q=g.advance(p,x*3*g.scale,z*3*g.scale)
      near(q.x,p.x+x*3*g.scale)
      near(q.z,p.z+z*3*g.scale)
    }
  }
})

test('正北沿负 Z、右转朝东，摇杆和键盘斜行均不加速',()=>{
  const [, ,gate,inside]=stopsFor(campus)[0]
  near(facing(gate,inside)*180/Math.PI,225,.002)
  assert.deepEqual(motionVector(0,1,0),[0,-1])
  near(motionVector(Math.PI/2,1,0)[0],1)
  near(motionVector(0,0,1)[0],1)
  for(const a of [0,1,3,5,10]){
    near(Math.hypot(...motionVector(a,-1,1)),1)
    near(Math.hypot(...motionVector(a,.3,-.4)),.5)
  }
})

test('南山门洞可通行，门柱、楼体、标牌、树干、湖面与校界不能穿越',()=>{
  for(const v of [-6.6,6.6]){
    const p=ground.stand(...gatePoint(-29.6,v)),[x,z]=gatePoint(53,v)
    const q=ground.advance(p,x-p.x,z-p.z)
    near(q.x,x);near(q.z,z)
  }
  for(const wing of campus.wings.filter(w=>!w.base))assert.equal(ground.stand(wing.x,wing.z),null)
  const cols=campus.wings.filter(w=>w.kind==='portal'&&w.bay>0)
  assert.ok(cols.length>=6)
  for(const part of cols){
    const angle=part.angle-90-part.step/2
    for(const r of [gateArc.radius-gateArc.halfDepth+.37,gateArc.radius+gateArc.halfDepth-.37]){
      assert.ok(ground.blocked(...point(...offset(...gateArc.center,angle,r,0))))
    }
  }
  for(const tree of site.trees)assert.ok(ground.blocked(tree.x,tree.z))
  assert.equal(ground.stand(...point(-66,100)),null)
  assert.equal(ground.stand(-500,-500),null)
  for(const {x,z} of campus.bridges)assert.ok(ground.stand(x,z))
  const signs=signPlan(campus)
  assert.equal(signs.length,13)
  for(const {at,links} of signs){
    assert.ok(Number.isFinite(ground.elevation(...at)))
    assert.ok(ground.blocked(...at))
    assert.equal(links.length,2)
    assert.ok(links.every(([,dest])=>dest.every(Number.isFinite)))
  }
})

test('南山全部路段双向可步行，教学区北路在桥头绕开寅初路护栏',()=>{
  assert.equal(campus.streets.length,126)
  for(const [i,[a,b]] of campus.streets.entries()){
    const ids=campus.edges[i]
    const bypass=ids.includes('lawn')&&ids.includes('hill')?[point(-117.5,-4)]:[]
    for(const [start,end] of [[a,b],[b,a]]){
      let p=ground.stand(...start)
      assert.ok(p,ids.join(' → '))
      for(const [x,z] of [...bypass,end]){
        p=ground.advance(p,x-p.x,z-p.z)
        near(p.x,x)
        near(p.z,z)
      }
    }
  }
})

test('第三人称相机靠近障碍时收回，远离障碍后放开',()=>{
  const [x,z]=point(0,0)
  const local=createGround(campus,{...site,signs:[{at:[x+unit*1.5,z]}]})
  assert.ok(local.cameraLimit(new Vector3(x,3,z),new Vector3(3*unit,0,0))<.5)
  assert.equal(local.cameraLimit(new Vector3(x,3,z),new Vector3(-3*unit,0,0)),1)
  assert.ok(local.advance(local.stand(x,z),5*unit,0).x<x+unit*1.5)
})

test('南山 38 位行人完整转弯无碰撞，全程与铺装面等高',()=>{
  const traffic=planTraffic(campus.streets,{walkways:site.walkways})
  const ways=[...traffic.filter(p=>p.pedestrian).map(p=>p.walkway),...extraWalks(site.walkways,campus)]
  assert.equal(ways.length,38)
  for(const way of ways){
    const cycle=2*(way.end-way.start-1.6)+Math.PI*1.6
    for(let t=0;t<cycle;t+=.06){
      const {x,z,y}=walkOnSidewalk(way,t)
      const stand=ground.stand(x,z)
      assert.ok(stand,'行人在 '+x+','+z+' 遇到障碍')
      near(stand.y,y,.015)
    }
  }
})

test('漫游定位给出校内道路与相邻街道，并区分导览名称',()=>{
  const roads=streetIndex(campus)
  const location=id=>streetHere(campus,roads,ground.stand(...stopsFor(campus).find(s=>s[0]===id)[2]),unit)
  assert.equal(location('gate').name,'南山正门')
  assert.equal(location('gate').note,'邻近 城南大道')
  assert.equal(location('lake').name,'元培南路')
  assert.equal(location('sports').name,'景岳路')
  assert.equal(location('crossing').name,'寅初路')
  assert.match(location('westGate').note,/常禧路/)
  assert.match(location('northGate').note,/文渊路/)
  assert.match(location('dorm').name,/导览/)
})

test('按路名进入时落脚点在对应道路或校门，规划路不作为漫游落脚点',()=>{
  const roads=streetIndex(campus)
  for(const road of roads){
    const stop=streetStart(road,ground)
    if(road.type==='planned')assert.equal(stop,null)
    else if(road.type==='city'||road.name==='南山校门'){
      assert.ok(stopsFor(campus).some(s=>s[0]===stop))
    }else{
      const p=ground.stand(...stop[2])
      assert.ok(p)
      assert.ok(streetHere(campus,roads,p,unit).name.startsWith(road.name))
    }
  }
})

test('行走时仅裁去视锥外的静态面，退出或刷新阴影后恢复完整索引',()=>{
  const root=new Group(),camera=new PerspectiveCamera(55,1,.1,75)
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute([0,0,-9,1,0,-9,0,1,-9,0,0,225,1,0,225,0,1,225],3))
  const indices=[3,4,5,0,1,2]
  g.setIndex(indices)
  const mesh=new Mesh(g)
  mesh.name='街区道路和桥梁'
  root.add(mesh)
  camera.updateMatrixWorld()
  const visibility=walkingVisibility(root)
  for(let i=0;i<2;i++){
    visibility.update(camera)
    assert.equal(g.drawRange.count,3)
    assert.deepEqual([...g.index.array.slice(0,3)],[0,1,2])
    visibility.restore()
    assert.equal(g.drawRange.count,Infinity)
    assert.deepEqual([...g.index.array],indices)
    assert.equal(g.index.updateRanges.length,0)
  }
})

test('近景与远景行人按整体判定视野，转向时保留视野边缘的动作和帽檐',()=>{
  const batch=distantCrowd(new Group(),null,2)
  const camera=new PerspectiveCamera(60,1,.05,60)
  camera.position.y=1.3
  camera.updateMatrixWorld()
  batch.begin(camera)
  const front=new Vector3(0,0,-8)
  const back=new Vector3(0,0,8)
  assert.ok(batch.inView(front))
  assert.ok(!batch.inView(back))
  assert.ok(batch.inView(new Vector3(5,0,-8)))
  assert.ok(!batch.inView(new Vector3(8,0,-8)))
  camera.rotation.y=Math.PI
  camera.updateMatrixWorld()
  batch.begin(camera)
  assert.ok(!batch.inView(front))
  assert.ok(batch.inView(back))
  batch.end()
})
