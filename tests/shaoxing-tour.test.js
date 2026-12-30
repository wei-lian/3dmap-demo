import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, BoxGeometry, BufferGeometry, Color, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, PerspectiveCamera, Vector3 } from 'three'
import { validateTour,answerQuestion,districtFact,metricFact,briefingNodes } from '../src/services/shaoxing-tour.js'
import { itinerary,poseAt,walkingProfile,timeLabel } from '../src/views/shaoxing/tour/itinerary.js'
import { blendPose } from '../src/views/shaoxing/tour/navigation.js'
import { chartPoints,amount,rankDistricts } from '../src/views/shaoxing/tour/statistics.js'
import { districtColumns } from '../src/views/shaoxing/tour/district-columns.js'
import { neighbourhood,touches } from '../src/views/shaoxing/street-plan.js'
import { walkGround } from '../src/views/shaoxing/walk-ground.js'
import { planSize,reserved } from '../src/views/shaoxing/local-sites.js'
import { coverSampler,districtCover } from '../src/views/shaoxing/landscape.js'
import { townWorkshop } from '../src/views/shaoxing/models/town-mesh.js'
import { quarter } from '../src/views/shaoxing/models/old-quarter.js'
import { drawFleet } from '../src/views/shaoxing/tour/wupeng.js'
import { canalMotion } from '../src/views/shaoxing/tour/canal-motion.js'
import { dressStreet,cycleLine } from '../src/views/shaoxing/tour/streetscape.js'
import { pedalPose,riverside } from '../src/views/shaoxing/tour/riverside.js'
import { bakeSite } from '../src/views/shaoxing/tour/site-builder.js'
import { unpackGroup } from '../src/views/shaoxing/tour/site-cache.js'
import { routeWindow } from '../src/views/shaoxing/tour/road-inset.js'
import { triangleCells,watchGeometry,watchBuildings } from '../src/views/shaoxing/tour/visibility.js'
import { cityBlocks } from '../src/views/shaoxing/city-blocks.js'
import { cityLandmark } from '../src/views/shaoxing/tour/landmark.js'
import { shopSigns } from '../src/views/shaoxing/tour/shop-signs.js'
import { places,project } from '../src/views/shaoxing/places.js'

const json=path=>JSON.parse(readFileSync(new URL('../public/shaoxing/'+path+'.json',import.meta.url)))
const binary=name=>new Uint8Array(readFileSync(new URL('../public/shaoxing/'+name+'.bin',import.meta.url))).buffer
const city=json('tour/city'), script=json('tour/script')
const data={...json('city'),plots:json('landuse')}
const route=itinerary(script)
const drive=route.find('road')
const street=script.frames.street
const near=(a,b,epsilon=1e-5)=>assert.ok(Math.abs(a-b)<=epsilon,a+' ≠ '+b)

test('绍兴展厅 · 先讲六个专题，行车、步行、船和镜头仍在同一相对时刻',()=>{
  const reports=briefingNodes(city,script)
  assert.deepEqual(new Set(reports.map(n=>n.dataPanel)),new Set(city.themes.map(t=>t.id)))
  const plan=itinerary({...script,playlist:[...reports,...script.playlist]})
  const lead=reports.reduce((total,n)=>total+n.duration,0)
  near(lead,62);near(plan.total,route.total+lead)
  assert.equal(plan.nodes.length,18)
  for (const node of route.nodes) {
    const other=plan.find(node.id)
    near(other.start,node.start+lead)
    if(node.frame!=='city')near(other.frameOffset,node.frameOffset)
    for (const k of [.01,.36,.75,.99]){
      const a=route.locate(node.start+k*node.duration),b=plan.locate(other.start+k*other.duration)
      assert.equal(a.key,b.key)
      near(a.offset,b.offset)
      const ground=()=>0
      near(poseAt(a,ground).position.distanceTo(poseAt(b,ground).position),0)
    }
  }
  for(const [i,r] of reports.entries()){
    const theme=city.themes.find(t=>t.id===r.dataPanel)
    assert.deepEqual(r.layers,[theme.layer])
    assert.equal(r.narration[0].text,r.narration[0].subtitle)
    assert.deepEqual(r.endPosition,plan.nodes[i+1].position)
    assert.equal(r.spotlight.length,2)
    for (const id of r.spotlight) {
      assert.ok(theme.metrics.includes(id))
      assert.ok(r.narration[0].text.includes(city.metrics.find(m=>m.id===id).value))
    }
  }
})

test('绍兴展厅 · 专题播报使用同源指标，容纳无专题、缺值和零值，拦截错误配置',()=>{
  assert.deepEqual(briefingNodes(city,{...script,briefing:undefined}),[])
  const alt=structuredClone(city)
  const head=()=>briefingNodes(alt,script)[0].narration[0].text
  alt.metrics.find(m=>m.id==='population').value=0
  alt.metrics.find(m=>m.id==='gdp').value=null
  assert.match(head(),/演示数据.*0万人/)
  assert.doesNotMatch(head(),/535|8369|null|undefined/)
  alt.metrics.find(m=>m.id==='population').value=null
  alt.meta.demo=false;alt.meta.year=2031
  assert.match(head(),/2031年数据.*暂无统计数据/);assert.doesNotMatch(head(),/演示/)
  const bad=structuredClone(script)
  bad.briefing[0].text='项目{projects}'
  assert.throws(()=>validateTour(city,bad),/专题指标/)
  bad.briefing[0].text='项目{gdp'
  assert.throws(()=>validateTour(city,bad),/专题文案/)
  const badCity=structuredClone(city)
  badCity.guide[0].scene='missing'
  assert.throws(()=>validateTour(badCity,script),/讲解问题/)
  badCity.guide=city.guide
  badCity.points[0].lon=null
  assert.throws(()=>validateTour(badCity,script),/点位/)
  const car=structuredClone(script),road=car.playlist.find(n=>n.cameraType==='drive')
  road.corner=[road.position[0],road.position[2]]
  assert.throws(()=>validateTour(city,car),/行车参数/)
})

test('绍兴展厅 · 区县柱高、榜单、并列与讲解数值对应，退出后恢复地图锚点',()=>{
  const items=city.districts.map((name,i)=>({name,layer:'district',point:new Vector3(i,0,-i)}))
  const columns=districtColumns(items,city)
  const tied={...city.themes[0],counts:[1,2,1,0,0,2]}
  for(const topic of [...city.themes,tied]){
    const ranking=rankDistricts(city.districts,topic.counts)
    const high=ranking[0].value
    for (const progress of [.1,.6,1]){
      columns.update(topic,progress)
      assert.ok(columns.root.visible)
      for(const [i,item] of items.entries()){
        const fact=districtFact(city,topic,item.name)
        const row=ranking.find(r=>r.name===item.name)
        assert.equal(row.value,fact.value);assert.equal(row.rank,fact.rank)
        assert.equal(item.column.first,fact.rank===1)
        assert.equal(item.column.value,amount(fact.value)+fact.unit)
        assert.equal(columns.root.children[i].visible,fact.value>0)
        if(fact.value)near(item.column.point.y,13.2*progress*fact.value/high)
        assert.equal(item.point.y,0)
      }
    }
  }
  columns.update({...tied,counts:[]},1)
  assert.equal(columns.root.visible,false)
  assert.ok(items.every(i=>!i.column))
})

test('绍兴展厅 · 主题口径、图层与排名统计一致',()=>{
  assert.equal(validateTour(city,script).city,city)
  assert.equal(city.meta.demo,true)
  assert.equal(city.themes.length,6)
  assert.equal(city.layers.length,7)
  assert.equal(city.districts.length,6)
  for(const theme of city.themes){
    const rank=city.metrics.find(m=>m.id===theme.rank)
    near(theme.counts.reduce((x,y)=>x+y,0),rank.value)
    assert.ok(chartPoints(theme.chart).points.every(p=>Number.isFinite(p.y)))
    for(const id of theme.metrics)assert.ok(city.metrics.some(m=>m.id===id))
  }
  for(const stop of city.stops){
    assert.equal(route.find(stop.scene).checkIn,stop.id)
    assert.ok(stop.features.every(f=>f.title&&f.description))
  }
  assert.equal(amount(0),'0')
  assert.equal(amount(null),'—')
  assert.equal(amount(8274.79),'8,274.79')
})

test('绍兴展厅 · 零值、空图表可展示，非法配置显式失败',()=>{
  const copy=structuredClone(city)
  copy.themes[0].counts=[]
  copy.themes[0].chart.labels=[]
  copy.themes[0].chart.values=[]
  copy.metrics[0].value=0
  validateTour(copy,script)
  assert.equal(chartPoints(copy.themes[0].chart).points.length,0)
  const bad=structuredClone(script)
  bad.playlist[0].duration=0
  assert.throws(()=>validateTour(city,bad),/时间/)
  bad.playlist[0].duration=10
  bad.playlist[0].narration[1].at=-1
  assert.throws(()=>validateTour(city,bad),/旁白/)
  const inside=structuredClone(script)
  inside.playlist[0].interior=true
  assert.throws(()=>validateTour(city,inside),/室内/)
  delete inside.playlist[0].interior
  inside.playlist.find(n=>n.id==='study').interior='yes'
  assert.throws(()=>validateTour(city,inside),/室内/)
  copy.stops[0].features[0].marker=[0,1]
  assert.throws(()=>validateTour(copy,script),/景区/)
  delete copy.stops[0].features[0].marker
  copy.themes[0].metrics.push('does-not-exist')
  assert.throws(()=>validateTour(copy,script),/指标/)
})

test('绍兴展厅 · 街道分格保留跨格三角形，视角翻转和恢复不改原始顶点',()=>{
  const points=[]
  for(let i=0;i<2000;i++){
    for(const z of [-32,32])points.push(-12,0,z,9,0,z,4,2,z)
  }
  const geo=new BufferGeometry()
  const vertices=new Float32BufferAttribute(points,3)
  geo.setAttribute('position',vertices)
  const mesh=new Mesh(geo),group=new Group()
  group.position.set(8,0,2)
  group.add(mesh)
  const cells=mesh.userData.cells=triangleCells(mesh,10)
  assert.equal(cells.cells.length,2)
  assert.deepEqual(Array.from(cells.order).sort((a,b)=>a-b),Array.from({length:vertices.count},(_,i)=>i))
  for(const {lo,hi,start,end} of cells.cells){
    assert.equal(lo[0],-12)
    assert.equal(hi[0],9)
    assert.equal(end-start,6000)
    for(let i=start;i<end;i+=3) {
      assert.equal(cells.order[i]%3,0)
      assert.equal(cells.order[i+1],cells.order[i]+1)
      assert.equal(cells.order[i+2],cells.order[i]+2)
    }
  }
  const update=watchGeometry(group)
  const camera=new PerspectiveCamera(50,1,.1,500)
  camera.position.copy(group.position)
  function look(z,radius=0,fog=85) {
    camera.lookAt(8,0,z)
    camera.updateMatrixWorld()
    update(camera,fog,false,radius)
    return Array.from(geo.index.array.subarray(0,geo.drawRange.count))
  }
  const first=look(-70)
  assert.equal(first.length,6000)
  assert.ok(first.every(v=>vertices.getZ(v)===-32))
  const second=look(70)
  assert.equal(second.length,6000)
  assert.ok(second.every(v=>vertices.getZ(v)===32))
  assert.deepEqual(look(-70),first)
  assert.equal(look(-70,0,12).length,0)
  assert.deepEqual(look(-70,40),Array.from(cells.order))
  assert.deepEqual(Array.from(vertices.array),points)
  geo.dispose();mesh.material.dispose()
})

test('绍兴展厅 · 远景实例裁剪后恢复原有颜色和位置，缓存始终可重用',()=>{
  const group=new Group(),mesh=new InstancedMesh(new BoxGeometry(),undefined,4)
  group.add(mesh)
  for(const [i,z] of [-18,12,-21,22].entries()){
    mesh.setMatrixAt(i,new Matrix4().makeTranslation(i,0,z))
    mesh.setColorAt(i,new Color().setRGB(.25*i,.5,1-.25*i))
  }
  const matrix=mesh.instanceMatrix.array,color=mesh.instanceColor.array
  const positions=matrix.slice(),tints=color.slice()
  const camera=new PerspectiveCamera(56,1,.1,300)
  const update=watchGeometry(group,true)
  for(const [z,ids] of [[-25,[0,2]],[25,[1,3]],[-25,[0,2]]]){
    camera.lookAt(0,0,z)
    camera.updateMatrixWorld()
    update(camera,100,false,0)
    assert.equal(mesh.count,ids.length)
    for(const [i,src] of ids.entries()) {
      assert.deepEqual(mesh.instanceMatrix.array.slice(i*16,i*16+16),positions.slice(src*16,src*16+16))
      assert.deepEqual(mesh.instanceColor.array.slice(i*3,i*3+3),tints.slice(src*3,src*3+3))
    }
  }
  camera.position.z=50
  camera.lookAt(0,0,0)
  camera.updateMatrixWorld()
  update(camera,120,false,0)
  assert.equal(mesh.count,4)
  assert.deepEqual(mesh.instanceMatrix.array,positions)
  assert.deepEqual(mesh.instanceColor.array,tints)
  assert.deepEqual(matrix,positions)
  assert.deepEqual(color,tints)
  mesh.geometry.dispose();mesh.material.dispose();mesh.dispose()
})

test('绍兴展厅 · 预建街坊与即时加载相同，切换远近和朝向后恢复楼宇与脚影',()=>{
  const data=new ArrayBuffer(32*16),view=new DataView(data)
  for(let i=0;i<32;i++){
    const k=i*16
    view.setInt32(k,800+i*10,true)
    view.setInt32(k+4, i<16?500:2200,true)
    for(const [j,x] of [10,11,14,0].entries())view.setUint8(k+8+j,x)
    view.setUint16(k+14,i,true)
  }
  const create=()=>cityBlocks([],()=>0,data)
  const blocks=create(),control=create()
  const queue=blocks.prepare(1,1)
  let steps=0
  for(const _ of queue)steps++
  assert.ok(steps>0)
  assert.equal(blocks.root.visible,false)
  const check=watchBuildings(blocks.root)
  const cam=new PerspectiveCamera(55,1,.001,500)
  const active=root=>root.children.flatMap(g=>g.children).filter(m=>m.isInstancedMesh)
  for(const model of [blocks,control])model.update(1,1,5)
  const all=active(control.root)
  assert.deepEqual(active(blocks.root).map(m=>m.count),all.map(m=>m.count))
  function look(z,eye=1,d=5) {
    blocks.update(1,1,d)
    cam.position.set(1,.015,eye)
    cam.lookAt(1,.015,z)
    cam.updateMatrixWorld()
    check(cam)
    return active(blocks.root)
  }
  for(const m of look(0)){
    assert.equal(m.count,16)
    assert.ok(m.instanceMatrix.array[14]<1)
  }
  for(const m of look(3)){
    assert.equal(m.count,16)
    assert.ok(m.instanceMatrix.array[14]>1)
  }
  look(0,4,20)
  for(const [i,m] of look(0,4,5).entries()) {
    assert.equal(m.count,32)
    assert.deepEqual(m.instanceMatrix.array,all[i].instanceMatrix.array)
    if(m.instanceColor)assert.deepEqual(m.instanceColor.array,all[i].instanceColor.array)
  }
  blocks.dispose();control.dispose()
})

test('绍兴展厅 · 重复招牌只绘一份，三维牌面朝向和位置各自独立',()=>{
  const drawn=[]
  const canvas={getContext:()=>({drawImage:(...args)=>drawn.push(args)})}
  const old=globalThis.document
  globalThis.document={createElement:()=>canvas}
  try{
    const input={text:'绍兴',x:1,y:4,z:5,w:2,h:.75,yaw:0}
    const face=shopSigns([input,{...input,x:12,yaw:Math.PI/2},{...input,x:24,text:'茶馆'}],
      note=>({width:240,height:120,text:note.text}))
    assert.equal(drawn.length,2)
    const {position,uv}=face.geometry.attributes
    assert.equal(position.count,18)
    for(let i=0;i<6;i++){
      near(uv.getX(i),uv.getX(6+i))
      near(uv.getY(i),uv.getY(6+i))
      near(position.getZ(i),5)
      near(position.getX(i+6),12)
    }
    near(position.getZ(6),6)
    near(position.getZ(7),4)
    assert.notEqual(uv.getX(0),uv.getX(12))
    face.geometry.dispose();face.material.map.dispose();face.material.dispose()
  }finally{
    if(old===undefined)delete globalThis.document
    else globalThis.document=old
  }
})

test('绍兴展厅 · 每个镜头均有确定起点、停留及讲解，首尾位置连续',()=>{
  assert.equal(route.nodes.length,12)
  assert.ok(route.total>140 && route.total<165)
  assert.match(timeLabel(route.total),/^02:\d\d$/)
  for(const n of route.nodes){
    const {start,end}=n
    assert.equal(route.locate(start).node.id,n.id)
    assert.equal(route.locate(end-.001).node.id,n.id)
    assert.ok(n.narration.length)
    for(let i=0;i<n.narration.length;i++){
      const cue=n.narration[i],state=route.locate(start+cue.at+.00001)
      assert.equal(state.key,n.id+'-'+i)
      assert.equal(state.cue.subtitle,cue.subtitle)
    }
    const startPose=poseAt(route.locate(start),()=>1.173)
    const endPose=poseAt(route.locate(end-1e-6),()=>n.endPosition[1]-1.63)
    near(startPose.position.distanceTo(new Vector3(...n.position)),0)
    near(endPose.position.distanceTo(new Vector3(...n.endPosition)),0)
  }
  const last=route.nodes.at(-1),first=route.nodes[0]
  assert.deepEqual(last.endPosition,first.position)
  assert.deepEqual(last.endTarget,first.target)
  const left=poseAt(route.locate(drive.start-.0001))
  const right=poseAt(route.locate(drive.start))
  assert.ok(left.position.distanceTo(right.position)<.002)
  const angle=left.target.clone().sub(left.position).angleTo(right.target.clone().sub(right.position))
  assert.ok(angle<.01)
  assert.ok(blendPose(left,right,.5).position.distanceTo(right.position)<.01)
})

test('绍兴展厅 · 行车全段按 50 Hz 检查实际路幅、转弯减速与停车',()=>{
  for(let i=0;i<street.roads.length;i++){
    const name=street.roads[i]
    assert.ok(data.names.some(([label])=>label===name))
    const line=street.links[i]
    assert.ok(data.roads.some(([,p])=>p.some((a,k)=>a===line[0]&&line.every((v,j)=>v===p[k+j]))))
  }
  const plan=neighbourhood({name:street.roads[0],rank:4,paths:[street.links[0]]},data,[],new ArrayBuffer(),street.origin)
  const roads=plan.streets.filter(s=>[2,4].includes(s.rank))
  let last=drive.route.at(0),minGap=Infinity
  for(let t=.02;t<=drive.duration+drive.hold;t+=.02){
    const now=drive.route.at(t),{x,z}=now.position
    minGap=Math.min(minGap,Math.max(...roads.map(s=>s.half-s.distance(x,z))))
    assert.ok(now.speed>=-.0001&&now.speed<=drive.speed+.001)
    assert.ok(now.meters>=last.meters-1e-5)
    assert.ok(Math.abs(now.speed-last.speed)/.02<drive.braking+.005)
    if(now.meters>=drive.route.turnAt&&now.meters<=drive.route.exitAt)assert.ok(now.speed<=drive.turnSpeed+.05)
    assert.ok(now.position.distanceTo(last.position)<=drive.speed*.02+.0001)
    last=now
  }
  assert.ok(minGap>1,'行车中心至路边最小余量 '+minGap)
  near(last.speed,0);near(last.remaining,0)
  assert.ok(drive.route.length>220&&drive.route.length<235)
  assert.ok(Math.abs(last.heading)<.12)
  assert.deepEqual(drive.route.at(17).position,drive.route.at(17).position)
})

test('绍兴展厅 · 行车地图以实际轨迹取景，车标抵达停靠点且进度可回放',()=>{
  const map=routeWindow(drive.route.points)
  assert.equal(drive.route.rightTurn,true)
  for(let t=0;t<=drive.duration;t+=.1) {
    const v=drive.route.at(t).position
    const [x,z]=map.project([v.x,v.z])
    assert.ok(x>=25&&x<=225&&z>=20&&z<=91)
  }
  const stop=drive.route.at(drive.duration).position
  const [x,z]=map.project([stop.x,stop.z])
  near(map.endX,x);near(map.endY,z)
  const left=structuredClone(script)
  const car=left.playlist.find(n=>n.id==='road')
  car.endPosition[2]=48
  const alt=itinerary(left).find('road')
  assert.equal(alt.route.rightTurn,false)
  assert.notEqual(map.endY,routeWindow(alt.route.points).endY)
})

test('绍兴展厅 · 补景街坊避开水系、已知建筑、道路与保护范围',()=>{
  const plan=neighbourhood({name:street.roads[0],rank:4,paths:[street.links[0]]},data,json('buildings'),binary('blocks'),street.origin)
  plan.cover=districtCover(data.roads,coverSampler(binary('cover')))
  const w=townWorkshop('测试街坊',17)
  dressStreet(w,plan)
  assert.ok(plan.lanes.length>100)
  for(const [i,ring] of plan.lanes.entries()){
    for(const [u,v] of ring){
      assert.ok(!reserved((plan.x+u)/1000,(plan.z+v)/1000))
      assert.equal(plan.cover(plan.x+u,plan.z+v),4)
      assert.ok(!plan.wet(u,v))
      assert.ok(!plan.sites.some(p=>touches(p.ring,u,v,.25)))
      assert.ok(!plan.storefronts.some(r=>touches(r,u,v,.25)))
      assert.ok(!plan.lanes.some((r,j)=>i!==j&&touches(r,u,v,.25)))
      assert.ok(plan.streets.every(p=>p.distance(u,v)>p.half+2))
    }
  }
  for(const m of w.root.children){m.geometry.dispose();m.material.dispose()}
})

test('绍兴展厅 · 骑行脚踏相差半圈，腿长不变，回放时慢行道位置和轮角一致',()=>{
  const group=new Group(),update=riverside(group)
  const plan=neighbourhood({name:street.roads[0],rank:4,paths:[street.links[0]]},data,[],new ArrayBuffer(),street.origin)
  const lane=plan.streets.find(s=>s.active)
  const position=t=>{
    update(t)
    return group.children.map(m=>[...m.position.toArray(),m.children[1].rotation.z])
  }
  const before=position(2.4)
  for(let i=-70;i<289;i++){
    const t=i/10
    for(const [x,y,z] of position(t)) {
      near(z,cycleLine(x))
      assert.ok(!plan.wet(x,z)&&lane.distance(x,z)>lane.half+3)
      assert.ok(x>12&&x<226)
    }
    const poses=[pedalPose(t,-1),pedalPose(t,1)]
    near(poses[0].pedal[0]+poses[1].pedal[0],0)
    near(poses[0].pedal[1]+poses[1].pedal[1],.602)
    for(const {hip,knee,ankle} of poses) {
      const kneeJoint=new Vector3(...knee)
      near(kneeJoint.distanceTo(new Vector3(...hip)),.426)
      near(kneeJoint.distanceTo(new Vector3(...ankle)),.426)
    }
  }
  assert.deepEqual(position(2.4),before)
  group.traverse(m=>{m.geometry?.dispose();m.material?.dispose();if(m.isInstancedMesh)m.dispose()})
})

test('绍兴展厅 · 全程按 50 Hz 采样船体和桨叶，避开石阶、两岸、同航道船和桥墩',()=>{
  const w=quarter('乌篷船',42),water=new Group()
  drawFleet(w)
  const move=canalMotion(w.root,water,route)
  const start=route.find('canal').start, stone=route.find('stone')
  const duration=stone.end-start
  const boats=w.root.children,boxes=boats.map(()=>new Box3())
  assert.equal(boats.length,3)
  assert.equal(water.children.length,3)
  for(let j=0;j<=Math.ceil(duration*50);j++) {
    const t=Math.min(j/50,duration)
    move(t);w.root.updateMatrixWorld()
    boxes.forEach((b,i)=>b.setFromObject(boats[i],true))
    const [south,main,side]=boxes
    assert.ok(south.min.z>main.max.z+1)
    assert.ok(side.min.z>4.15+.265+.3 && side.max.z<7.95-.265-.3)
    for(const b of [south,main]) {
      const span=Math.max(Math.abs(b.min.x),Math.abs(b.max.x))
      assert.ok(b.min.z>-46&&b.max.z<46&&span<2.67)
      if(b.min.z<1.66&&b.max.z>-1.66)assert.ok(span<2.25-.5 && b.max.y<2)
      if(b.min.z< -24.9||b.max.z>26.9)assert.ok(span<2.545-.35)
    }
  }
  const t=stone.start-start+(stone.end-stone.start)*.52
  move(t);w.root.updateMatrixWorld()
  near(boats[1].position.z,0)
  const pose=boats[1].children[0].matrixWorld.clone()
  const wake=water.children[1].position.clone()
  move(t-4);w.root.updateMatrixWorld()
  assert.ok(!pose.equals(boats[1].children[0].matrixWorld))
  move(t);w.root.updateMatrixWorld()
  assert.ok(pose.equals(boats[1].children[0].matrixWorld))
  assert.ok(wake.equals(water.children[1].position))
})

test('绍兴展厅 · 延迟帧不会跳过整句，暂停、无声播放与显式定位保持原时刻',()=>{
  const at=route.find('downtown').start+4
  const late=route.locate(route.advance(at-.05,.485,true))
  assert.equal(late.key,'downtown-1')
  near(late.offset,0)
  near(route.advance(at-.05,.485,false),at+.435)
  near(route.advance(at+.35,0,true),at+.35)
  near(route.locate(at+.435).offset,.435)
  for (const scene of route.nodes)for (const [i,c] of scene.narration.entries()){
    const start=scene.start+c.at
    if(!start)continue
    const frame=route.locate(route.advance(start-.02,.94,true))
    assert.equal(frame.key,scene.id+'-'+i)
    near(frame.offset,0)
  }
})

test('绍兴展厅 · 分句音频有非静音采样且不会越过下一字幕或镜头',()=>{
  const index=json('tour/voice/index')
  function check(id,text,limit=60){
    const entry=index[id]
    assert.equal(entry.text,text)
    const wav=readFileSync(new URL('../public/shaoxing/tour/voice/'+entry.file,import.meta.url))
    assert.equal(wav.toString('ascii',0,4),'RIFF')
    assert.equal(wav.toString('ascii',8,12),'WAVE')
    const body=wav.indexOf('data',36)
    const bytes=wav.readUInt32LE(body+4),duration=bytes/wav.readUInt32LE(28)
    assert.ok(duration>1&&duration<=limit,id+' '+duration+' / '+limit)
    assert.ok(wav.subarray(body+8).some(sample=>sample>12))
    near(duration,entry.duration,.012)
  }
  for(const scene of [...briefingNodes(city,script),...route.nodes])scene.narration.forEach(({text,at},i)=>{
    const limit=(scene.narration[i+1]?.at??scene.duration+scene.hold)-at
    check(scene.id+'-'+i,text,limit)
  })
  city.guide.forEach((g,i)=>check('guide-'+i,g.answer))
  const facts=city.metrics.map(m=>metricFact(city,m))
  for(const topic of city.themes)for(const name of city.districts)facts.push(districtFact(city,topic,name))
  for(const fact of facts)check(fact.clip,fact.answer)
  for(const spot of city.stops){
    check('site-'+spot.id,spot.description)
    spot.features.forEach(f=>check(spot.id+'-'+f.id,f.description))
  }
})

test('绍兴展厅 · 区县和全市问答分开，保留零值、并列名次和缺项，口径不符不算占比',()=>{
  const zh=answerQuestion('诸暨市常住人口有多少？',city)
  assert.equal(zh.area,'诸暨市');assert.equal(zh.value,122.7)
  assert.equal(zh.rank,1);assert.equal(zh.share,'22.9%')
  assert.match(zh.answer,/2025年演示数据.*诸暨市.*122.7万人/)
  assert.equal(answerQuestion('柯桥区有多少所学校？',city).value,196)
  assert.equal(answerQuestion('这里有几个园区？',city,null,'上虞区').value,6)
  assert.equal(answerQuestion('新昌公交站有多少',city).value,779)
  assert.equal(answerQuestion('嵊州有多少重点项目',city).value,19)
  assert.match(answerQuestion('全市游客量',city,city.stops[0]).answer,/全市.*8916.5/)
  const noGDP=answerQuestion('诸暨 GDP',city)
  assert.match(noGDP.answer,/暂无分区数据/)
  assert.doesNotMatch(noGDP.answer,/8369/)
  const theme={...city.themes[0],counts:[0,1,1,1,2,3]}
  assert.equal(districtFact(city,theme,'越城区').value,0)
  assert.equal(districtFact(city,theme,'柯桥区').rank,3)
  assert.equal(districtFact(city,theme,'上虞区').rank,3)
  assert.equal(districtFact(city,theme,'新昌县').share,'')
  assert.equal(districtFact(city,{...theme,counts:[]},'越城区').clip,undefined)
  assert.equal(districtFact(city,theme,'不存在的地区'),undefined)
  for(const m of city.metrics){
    const fact=metricFact(city,m)
    assert.equal(answerQuestion('绍兴市'+m.title,city).answer,fact.answer)
  }
})

test('绍兴展厅 · 问答匹配到镜头、指标来源和场景上下文',()=>{
  const ask=(text,s)=>answerQuestion(text,city,s)
  for(const entry of city.guide)assert.equal(ask(entry.question).answer,entry.answer)
  assert.equal(ask('三味书屋在哪里').scene,'study')
  assert.equal(ask('想看八字桥').scene,'bridge')
  assert.equal(ask('去绍兴大学').theme,'education')
  assert.match(ask('绍兴的GDP是多少').answer,/8369.2亿元.*演示数据/)
  assert.match(ask('游客量',city.stops[0]).answer,/演示值.*鲁迅故里/)
  assert.match(ask('天气怎么样').answer,/我可以/)
})

for(const id of ['luxun','bazi'])test('绍兴展厅 · '+id+' 后台网格转移、打卡点和全程脚下净空',()=>{
  const extent=Object.fromEntries(['street','luxun','bazi'].map(k=>[k,planSize(k)]))
  const {groups,buffers}=bakeSite(id,{street,data,homes:[],blocks:new ArrayBuffer(),extent})
  const transferred=structuredClone(groups,{transfer:buffers})
  assert.ok(buffers.every(b=>b.byteLength===0))
  const root=unpackGroup(transferred.root)
  const aerial=transferred.root.aerial
  const point=project(places.find(p=>p.id===id))
  const silhouette=cityLandmark(aerial,point,id,.004)
  assert.equal(silhouette.geometry.attributes.color.count,aerial.position.length/3)
  assert.ok(aerial.position.length>9000&&aerial.position.length<root.children.reduce((n,m)=>n+m.geometry.attributes.position.array.length,0)*.26)
  assert.equal(silhouette.rotation.y,root.rotation.y)
  near(silhouette.position.x,point[0]);near(silhouette.position.z,point[1])
  const tip=new Vector3(0,0,100)
  near(silhouette.localToWorld(tip).distanceTo(silhouette.position),.1)
  silhouette.geometry.dispose();silhouette.material.dispose()
  const ground=walkGround(root)
  const spot=city.stops.find(s=>s.id===id)
  for(const feature of spot.features){
    assert.ok(root.children.some(mesh=>feature.mesh.split('|').some(k=>mesh.name.includes(k))),feature.title)
    const [x,y,z]=feature.position
    const foot=ground.stand(x,z,y-1.63)
    assert.ok(foot,feature.title)
  }
  const walk=route.find(spot.scene)
  const profile=walkingProfile(walk,ground)
  near(profile(0)+1.63,walk.position[1],.001)
  near(profile(1)+1.63,walk.endPosition[1],.001)
  for(let i=1;i<=200;i++)assert.ok(Math.abs(profile(i/200)-profile((i-1)/200))<.075)
  if(id==='luxun'){
    const study=route.find('study')
    assert.equal(study.interior,true)
    assert.ok(study.position[0]<18.5&&study.endPosition[0]>18.7&&study.endPosition[0]<22)
    const notes=root.userData.inscriptions
    for(const text of ['三味書屋','至樂無聲惟孝悌','太羹有味是讀書']){
      const inscription=notes.find(n=>n.text===text)
      assert.equal(inscription.vertical,text.length>4)
      assert.ok(inscription.x>study.endPosition[0])
    }
    const road=unpackGroup(transferred.road)
    assert.ok(road.children.some(m=>m.name.includes('商铺')))
    const inset=road.userData.inset
    assert.ok(inset.streets.some(s=>s.d.includes('M-11,0L281,11')))
    assert.ok(inset.canals.length>0&&inset.shops.includes('Z'))
    assert.doesNotMatch(JSON.stringify(inset),/NaN|Infinity/)
  }
  if(id==='bazi')assert.equal(root.children.filter(m=>m.name.startsWith('乌篷船 · ')).length,3)
})
