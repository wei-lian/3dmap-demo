import { townWorkshop } from './models/town-mesh.js'
import { neighbourhood, touches } from './street-plan.js'
import { drawBalustrades, drawBuildings, drawStreets, verge } from './street-scenery.js'
import { drawHomes, infill } from './street-homes.js'

const {abs, min, max, hypot} = Math

function viewpoints(plan) {
  const active=plan.streets.filter(s=>s.active)
  const at=s=>max(0,min(s.length, -(s.ax*s.u + s.az*s.v)))
  const score=s=>s.distance(0,0)-min(36,s.length)*.15
  active.sort((a,b)=>score(a)-score(b))
  const line=active[0]
  const stops=[], names=['沿街漫步','街道一侧','回望街口','街边远眺']
  const blocked=(x,z)=>plan.sites.some(({ring})=>touches(ring,x,z,.71))
  function attempt(s,t,direction,side,minSpacing) {
    if(t<0||t>s.length||stops.length>=4)return
    const inset=s.half+(s.rank<=4?2.34:1.84)
    for(const offset of [side*inset,-side*inset,0]) {
      const [x,z]=s.point(t,offset)
      if(max(abs(x),abs(z))>292||blocked(x,z))continue
      if(stops.some(([,u,,v])=>hypot(x-u,z-v)<minSpacing))continue
      // Keep the first few steps unobstructed on a straight pavement.
      const [tx,tz]=s.point(t+direction*56,-offset*.18)
      if (minSpacing>=3 && [.02,.05,.09,.14].some(k=>blocked(x+k*(tx-x),z+k*(tz-z))))continue
      stops.push([names[stops.length],x,offset ? .962 : 1,z,tx,2.36,tz])
      return
    }
  }
  for(const s of active) {
    const t=at(s)
    attempt(s,t,t>s.length*.63?-1:1,1,36)
    for(const k of [-1,1])attempt(s,t+k*min(123,s.length*.375),-k,-k,27)
    if(stops.length===4)break
  }
  for(const s of active) {
    for(const k of [.1,.86,.33,.68])attempt(s,k*s.length,k>.5?-1:1,-1,3)
    if(stops.length===4)break
  }
  if (stops.length<3) {
    for(const k of [.3,.6,.8,.1])attempt(line,k*line.length,1,1,.25)
  }
  const views=[
    {name:'街区鸟瞰',target:[0,1,0],distance:398,dir:[-line.u*.84+line.v*.54,.98,-line.v*.84-line.u*.54]},
    {name:'沿街低空',target:[0,4,0],distance:86,dir:[-line.u,.41,-line.v]},
    {name:'道路侧面',target:[0,4,0],distance:156,dir:[line.v,.76,-line.u]}
  ]
  return {stops,views}
}

// Geometry is baked in local metres, with a separate projected centre in km.
// Only the public street/shoreline paths and mapped footprint locations come
// from GIS. Facades, lanes, signs and plantings are illustrative.
export function buildStreet(road,data,buildings,blocks) {
  const plan=neighbourhood(road,data,buildings,blocks)
  plan.homes=infill(plan,data.coverAt)
  plan.coverAt=data.coverAt
  return streetModel(road,plan)
}

export function streetModel(road,plan,decorate) {
  const {stops,views}=viewpoints(plan)
  const w=townWorkshop(road.name, Math.round(plan.x*71+plan.z*113), !!plan.homes)
  const {root}=w
  root.userData.metresPerUnit=1
  root.userData.groundAt=(x,z)=>abs(x)<=320 && abs(z)<=320 && !plan.wet(x,z) ? .94 : undefined
  plan.streets.sort((a,b)=>Number(b.active)-Number(a.active))
  drawStreets(w,plan)
  drawBuildings(w,plan.sites.filter(site=>!site.house))
  if(plan.homes){
    drawHomes(w,plan.homes)
    drawBalustrades(w,plan,stops)
  }
  const occupied=verge(w,plan,stops,road.name)
  if(plan.homes)root.userData.landscape={plan,occupied,stops}
  decorate?.(w,plan)
  // The far end of the block can lie hundreds of metres past the camera.
  // A depth bias on each cartographic layer keeps paint stable at that range.
  const bias={'街坊地表':14,'街坊用地':12,'水面':10,'路缘与人行道':8,'道路与步道':6,'标线':4,'过街线':2}
  for(const mesh of [...root.children]) {
    if(!mesh.geometry.attributes.position.count) {
      mesh.geometry.dispose()
      root.remove(mesh)
    } else if (bias[mesh.name]) {
      mesh.castShadow=false
      mesh.material=mesh.material.clone()
      mesh.material.polygonOffset=true
      mesh.material.polygonOffsetUnits=bias[mesh.name]
      mesh.renderOrder=-bias[mesh.name]
      if (mesh.name==='街坊用地') mesh.name='街坊地表'
    }
  }
  return {root,views,stops,center:[plan.x/1000,plan.z/1000]}
}
