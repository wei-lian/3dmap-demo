// Use the map's real planting, road and parcel functions to assemble the editable scene.
import { writeFileSync } from 'node:fs'
import { Color, Group } from 'three'
import { getCampus, roadWidth } from '../../src/views/campus/campus-data.js'
import { randomStream } from '../../src/views/campus/district-layout.js'
import { district } from '../../src/views/campus/district.js'
import { plantCampus } from '../../src/views/campus/scenery.js'
import { streetscape, treePlacement, extraBuildings, outdoorFacilities, roadSurface } from '../../src/views/campus/site-plan.js'
import { traffic } from '../../src/views/campus/scene.js'
import { humanScale, terraces, entryBeds, streamMouth } from '../../src/views/campus/nanshan/grounds.js'
import { point, gateArc } from '../../src/views/campus/nanshan/buildings.js'
import { trailSurface, garden } from '../../src/views/campus/nanshan/garden.js'

const campus = getCampus('nanshan')
const centers=Object.fromEntries(campus.buildings.map(b=>[b.id,[b.x,b.center]]))
const source={centers,origin:point(0,0),gateArc,unit:campus.unit,turf:campus.turf,wings:campus.wings,entries:campus.entries}
if (process.argv[3]==='campus-sample') {
  writeFileSync(process.argv[2],JSON.stringify(source))
  process.exit(0)
}
const furniture = streetscape(campus)
const instances = [
  ...campus.buildings.map(b=>({name:'shell_'+b.id, x:b.x, z:b.center})),
  ...extraBuildings(campus), ...outdoorFacilities(campus), ...furniture.props
]
const ground = new Group()
const elevation=plantCampus(ground, campus, randomStream(14719), null, {
  trees(_,trees) { instances.push(...trees.map(treePlacement)) }
}, furniture.props)
const hills = ground.children.filter(m=>m.name==='山坡').map(m=>{
  const {position}=m.geometry.attributes
  const coords=[]
  for (let i=0; i<position.count; i++) coords.push([position.getX(i)+m.position.x, position.getY(i), position.getZ(i)+m.position.z])
  return {coords, indices:Array.from(m.geometry.index.array)}
})
// The editable campus contains the neighbourhood belt. Distant scenery stays procedural.
const context = district(campus,{place(_,items){
  instances.push(...items.filter(p => p.name!=='grove' || Math.hypot(p.x-570,p.z-420)<875))
}})
// Keep the precise road widths, intersections, planted lots, sidewalks and doorsteps.
// Cycles makes its own contact shadows, so leave out the web's painted shadows.
const surroundings = ['街坊与远山','街区道路和桥梁','滨水河道'].map(name=>{
  const {position,color} = context.root.getObjectByName(name).geometry.attributes
  const quads=[]
  for(let i=0;i<position.count;i+=4){
    const points=[0,1,2,3].map(j=>[position.getX(i+j),position.getY(i+j),position.getZ(i+j)])
    if(!points.some(([x,_,z])=>Math.hypot(x-570,z-420)<1300))continue
    const tint='#'+new Color().fromBufferAttribute(color,i).getHexString()
    if(tint==='#415966'||tint==='#526968')continue
    quads.push({points,tint})
  }
  return {name,quads}
})
context.dispose()
const roads=new Group(), pipes=new Group()
const step = traffic(roads,pipes,campus.streets,undefined,furniture.walkways,humanScale)
// An editable second of walking, sampled from the same two-link IK as the browser.
const students=Array.from({length:24},(_,frame)=>{
  step(frame/24)
  return roads.children.map(o=>{
    const pose={}
    o.traverse(n=>{
      if(n.userData.joint)pose[n.userData.joint]={rotation:n.rotation.toArray().slice(0,3), offset:n.position.toArray()}
    })
    return {position:o.position.toArray(), angle:o.rotation.y, scale:o.scale.x, pose}
  })
})
const {boundary,water,streets,roadInfo,track,courts,turf,wings,aprons,pitches,bridges,unit}=campus
const portraitOut=roads.children.at(-1).userData.sidewalkOutward
const data={instances,hills,students,portraitOut,boundary,water,streets,surroundings,roadWidth,roadSurface,
  strips:furniture.strips,roadInfo,track,courts,turf,wings,aprons,pitches,bridges,unit,
  garden,terraces,entryBeds,outlet:streamMouth.map(p=>point(...p)),trails:trailSurface(elevation),...source}
writeFileSync(process.argv[2], JSON.stringify(data, (_,v)=>typeof v==='number'?Math.round(v*1e5)/1e5:v))
