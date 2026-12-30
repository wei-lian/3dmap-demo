// 在完整城市数据上重复验算展厅近景。坐标均为模型内的米，不代表现场测量。
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Box3,Group,Vector3,Raycaster} from 'three'
import {coverSampler,districtCover} from '../src/views/shaoxing/landscape.js'
import {neighbourhood,touches} from '../src/views/shaoxing/street-plan.js'
import {planSize,reserved} from '../src/views/shaoxing/local-sites.js'
import {townWorkshop} from '../src/views/shaoxing/models/town-mesh.js'
import {quarter} from '../src/views/shaoxing/models/old-quarter.js'
import {dressStreet} from '../src/views/shaoxing/tour/streetscape.js'
import {bakeSite} from '../src/views/shaoxing/tour/site-builder.js'
import {unpackGroup} from '../src/views/shaoxing/tour/site-cache.js'
import {drawFleet} from '../src/views/shaoxing/tour/wupeng.js'
import {canalMotion} from '../src/views/shaoxing/tour/canal-motion.js'
import {itinerary} from '../src/views/shaoxing/tour/itinerary.js'

const read=name=>readFileSync(new URL('../public/shaoxing/'+name,import.meta.url))
const binary=name=>new Uint8Array(read(name+'.bin')).buffer
const json=name=>JSON.parse(read(name+'.json'))
const script=json('tour/script'),street=script.frames.street
const data={...json('city'),plots:json('landuse')},homes=json('buildings')
const blocks=binary('blocks'),cover=binary('cover')

function checkYards() {
  const road={name:street.roads[0],paths:[street.links[0]],rank:4}
  const plan=neighbourhood(road,data,homes,blocks,street.origin)
  plan.cover=districtCover(data.roads,coverSampler(cover))
  const w=townWorkshop('院落净空',17)
  dressStreet(w,plan)
  const positions=w.root.children.find(m=>m.name.includes('院坪')).geometry.attributes.position.array
  const unique=new Map()
  for(let i=0;i<positions.length;i+=3){
    const x=positions[i],z=positions[i+2]
    unique.set(Math.round(x*5)+'|'+Math.round(z*5),[x,z])
  }
  const violations={reserved:0,streets:0,homes:0,shops:0,water:0,other:0}
  function check([x,z]){
    if(reserved((plan.x+x)/1000,(plan.z+z)/1000))violations.reserved++
    if(plan.streets.some(s=>s.distance(x,z)<s.half+2))violations.streets++
    if(plan.sites.some(s=>touches(s.ring,x,z,.25)))violations.homes++
    if(plan.storefronts.some(s=>touches(s,x,z,.25)))violations.shops++
    if(plan.wet(x,z))violations.water++
    if(plan.cover(plan.x+x,plan.z+z)!==4)violations.other++
  }
  unique.forEach(check)
  plan.lanes.forEach(ring=>ring.forEach(check))
  console.log('院落与民居', {buildings:plan.lanes.length,yardSamples:unique.size,
    buildingCorners:plan.lanes.length*4,violations})
  assert.ok(plan.lanes.length>0&&unique.size>plan.lanes.length*4)
  assert.ok(Object.values(violations).every(n=>n===0))
}

function checkRiver() {
  const tour=itinerary(script),fleet=quarter('船体净空',42)
  drawFleet(fleet)
  const move=canalMotion(fleet.root,new Group(),tour)
  const stop=tour.find('stone').end-tour.find('canal').start
  const limits=fleet.root.children.map(()=>new Box3())
  const river=new Box3(),steps=new Box3()
  let along=Infinity
  for(let i=0;i<=Math.ceil(stop*50);i++){
    move(Math.min(i/50,stop))
    fleet.root.updateMatrixWorld()
    const boxes=fleet.root.children.map(m=>new Box3().setFromObject(m,true))
    along=Math.min(along,boxes[0].min.z-boxes[1].max.z)
    boxes.forEach((box,index)=>{
      limits[index].union(box)
      if(index===2)return
      if(box.min.z<1.66 && box.max.z>-1.66)river.union(box)
      if(box.min.z< -24.9 || box.max.z>26.9)steps.union(box)
    })
  }
  assert.equal(limits.length,3)
  assert.ok(!river.isEmpty()&&!steps.isEmpty())
  const span=box=>Math.max(Math.abs(box.min.x),Math.abs(box.max.x))
  const gaps={mainSide:2.25-span(river),mainAbove:4-river.max.y,steps:2.545-span(steps),
    branch:Math.min(limits[2].min.z-4.415,7.685-limits[2].max.z),along}
  console.log('船体与桨叶包围盒',JSON.stringify({samples:Math.ceil(stop*50)+1,limits,river,steps}))
  console.log('最小余量（米）',gaps)
  assert.ok(gaps.mainSide>.5 && gaps.mainAbove>2 && gaps.steps>.35 && gaps.branch>.3 && gaps.along>1)
}

function checkView() {
  const extent=Object.fromEntries(['street','luxun','bazi'].map(k=>[k,planSize(k)]))
  const {groups}=bakeSite('luxun',{street,data,homes,blocks,cover,extent})
  const root=unpackGroup(groups.root),road=unpackGroup(groups.road)
  const eye=new Vector3(...script.playlist.find(c=>c.id==='road').endPosition)
  const blocked=[]
  let checked=0
  for(const h of [3,5.6,7.6])for(const z of [19,21,23,26,29,30,32,34]){
    const end=root.localToWorld(new Vector3(101.4,h,z))
    const ray=new Raycaster(eye,end.clone().sub(eye).normalize(),.1,eye.distanceTo(end)-.3)
    const hit=ray.intersectObjects([root,road]).find(a=>a.object.visible)
    if(hit)blocked.push({h,z,name:hit.object.name,point:hit.point.toArray()})
    checked++
  }
  console.log('停车后对景墙的静态视线',{checked,blocked})
  assert.deepEqual(blocked,[])
}

checkYards()
checkRiver()
checkView()
console.log('通过街坊、船行与景墙视线检查。')
