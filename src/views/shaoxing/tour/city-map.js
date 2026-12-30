import * as T from 'three'
import { surface } from '../terrain.js'
import { cityBlocks } from '../city-blocks.js'
import { inside } from '../street-plan.js'
import { districts, places, project } from '../places.js'
import { release } from '../viewer.js'
import { cartography } from './cartography.js'
import { cityRoute } from './city-route.js'
import { districtColumns } from './district-columns.js'
import { watchBuildings } from './visibility.js'
import { cityLandmark } from './landmark.js'
import { planSize } from '../local-sites.js'

// 侧壁和两条发光边沿均沿原行政边界生成。
function border(geo) {
  const line=geo.data.outline, pos=[],colors=[],indices=[]
  const root=new T.Group()
  const levels=[0x6bfbff,0x249fba,0x0a3d5d,0x0c263d,0x16b3b5,0x0e3f5c]
  for(let i=0;i<line.length;i+=2) {
    const x=line[i]/1000,z=line[i+1]/1000,h=geo.height(x,z)
    for(const [j,y] of [h+.045,h-.3,-1.15,-2.65,-2.81,-3.09].entries()){
      const k=pos.length/3
      pos.push(x,y,z);colors.push(...new T.Color(levels[j]).toArray())
      if(i&&j)indices.push(k-7,k-1,k,k-7,k,k-6)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices)
  root.add(new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})))
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=640
  const ctx=canvas.getContext('2d')
  ctx.beginPath()
  for(let i=0;i<line.length;i+=2)ctx.lineTo(320+line[i]*.004,320+line[i+1]*.004)
  ctx.closePath();ctx.lineWidth=12;ctx.strokeStyle='#16d2ee'
  ctx.filter='blur(18px)';ctx.stroke()
  ctx.filter='blur(4px)';ctx.strokeStyle='#0198cb';ctx.lineWidth=2;ctx.stroke()
  const glow=new T.Mesh(new T.PlaneGeometry(160,160),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(canvas),color:0x35edff,transparent:true,depthWrite:false,blending:T.AdditiveBlending
  }))
  glow.rotation.x=-Math.PI/2;glow.position.y=-3.36
  root.add(glow)
  return root
}

// 亮点从现有建筑位置抽样，仅作城市灯光表现，不代表人口或实时车流。
function lights(geo,blocks) {
  const points=[],bin=new DataView(blocks)
  const occupied=new Set()
  for(let i=0;i<bin.byteLength;i+=64) {
    const x=bin.getInt32(i,true)/1000,z=bin.getInt32(i+4,true)/1000
    const cell=Math.floor(x*2.6)*500+Math.floor(z*2.6)
    if(occupied.has(cell))continue
    occupied.add(cell)
    points.push(x,geo.height(x,z)+.16,z)
  }
  const geom=new T.BufferGeometry()
  geom.setAttribute('position',new T.Float32BufferAttribute(points,3))
  return new T.Points(geom,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{time:{value:0},strength:{value:1}},
    vertexShader:`
      uniform float time;
      varying float b;
      void main() {
        b=.62+.38*sin(time*1.5+position.x*65.+position.z*45.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=1.15+1.6*b;
      }`,
    fragmentShader:`
      varying float b;
      uniform float strength;
      void main(){
        float g=1.-smoothstep(.06,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(1.,.72,.29,g*strength*b*.52);
      }`
  }))
}

const labels={
  越城区:[2,-30],柯桥区:[-17,-29],上虞区:[30,-28],诸暨市:[-36,14],嵊州市:[11,15],新昌县:[33,44]
}
const ringsFor=data=>Object.entries(data.districts).map(([name,rings])=>({
  name,rings:rings.map(r=>Array.from({length:r.length/2},(_,i)=>[r[2*i]/1000,r[2*i+1]/1000]))
}))

function mapItems(geo,city) {
  const list=[]
  function add(layer,item,priority=2,anchor=project(item)) {
    const [x,z]=anchor
    list.push({...item,id:item.id||layer+'-'+list.length,layer,priority,point:new T.Vector3(x,geo.height(x,z)+.019,z)})
  }
  for(const d of districts)add('district',d,9,labels[d.name])
  for(const place of places){
    add('scenic',place,city.stops.some(s=>s.id===place.id)?10:3)
    if(['bazi','luxun','qian','dayu','caoe','lanting','xishi','shusheng'].includes(place.id))
      add('heritage',{...place,id:'heritage-'+place.id,place:place.id},6)
  }
  for (const p of geo.locations) {
    if(p.kind==='高校')add('schools',{...p,campus:p.name.includes('南山校区')},p.name.includes('南山')?11:6)
    if(p.kind==='铁路'||p.kind==='地铁')add('traffic',p,p.kind==='铁路'?5:1)
  }
  for(const p of city.points)add(p.layer,p,7)
  return list.sort((a,b)=>b.priority-a.priority)
}

export function cityMap(geo,city,homes,blocks,tour,script,refresh) {
  const scene=new T.Scene()
  const paint=cartography(geo,city,script.frames.street.origin)
  const land=new T.Mesh(surface(geo.raw,geo.height),paint.material)
  const glow=lights(geo,blocks), buildings=cityBlocks(homes,geo.height,blocks)
  const cull=watchBuildings(buildings.root)
  const [ox,oz]=script.frames.street.origin
  const batches=buildings.prepare(ox/1000,oz/1000)
  let warming
  function warm() {
    const until=performance.now()+4
    do {
      if(batches.next().done)return
    }while(performance.now()<until)
    warming=requestAnimationFrame(warm)
  }
  warming=requestAnimationFrame(warm)
  const sun=new T.DirectionalLight(0x92e2ff,2.2)
  sun.position.set(-46,72,28)
  scene.add(land,border(geo),glow,buildings.root,sun,new T.HemisphereLight(0x98bcdf,0x0f3950,1.32))
  const items=mapItems(geo,city),areas=ringsFor(geo.data)
  const columns=districtColumns(items,city)
  scene.add(columns.root)
  const landmarks=new T.Group()
  landmarks.visible=false
  scene.add(landmarks)
  function addSite(id,{root,road}) {
    const item=items.find(p=>p.id===id)
    if(!item||landmarks.getObjectByName(id))return
    const {x,z}=item.point
    const [w,h]=planSize(id)
    let top=geo.height(x,z)
    for(const u of [-1,1])for(const v of [-1,1])top=Math.max(top,geo.height(x+w*u/2000,z+h*v/2000))
    landmarks.add(cityLandmark(root.aerial,[x,z],id,top))
    if(road)landmarks.add(cityLandmark(road.aerial,[ox/1000,oz/1000],'street',geo.height(ox/1000,oz/1000)))
    refresh()
  }
  const route=cityRoute(geo,tour,script,items)
  scene.add(route.root)
  const districtAt=({x,z})=>areas.find(a=>a.rings.some(r=>inside(r,x,z)))?.name
  const rays=new T.Raycaster()
  function pick(mouse,camera) {
    rays.setFromCamera(mouse,camera)
    const district=columns.pick(rays)
    if(district)return district
    if(landmarks.visible) {
      const spot=rays.intersectObject(landmarks)[0]
      if(spot&&spot.object.name!=='street')return items.find(p=>p.id===spot.object.name)
      if(spot){
        const part=spot.object.userData.parts.find(p=>spot.faceIndex<p.end)
        const shop=part?.name.includes('商铺')
        return {layer:'building',name:shop?'沿街商铺':'背街民居',point:spot.point,area:'越城区',
          description:shop?'行车路线经过的沿街商铺，屋顶、门窗和店招为街区示意。':'老街沿线的民居和院落。此处为补充街区风貌的示意建筑，暂未接入楼宇档案。'}
      }
    }
    if (buildings.root.visible) {
      const groups=buildings.root.children.filter(g=>g.visible)
      const hit=rays.intersectObjects(groups).find(o=>o.object.visible && !o.object.material.transparent)
      if(hit) {
        const area=districtAt(hit.point)
        return {layer:'building',area,name:hit.object.parent.name,point:hit.point,
          description:hit.object.isInstancedMesh?'此处按街坊位置和建筑高度示意，暂未接入楼宇档案。':'此处采用公开地图中的建筑轮廓，高度和立面包含推定。'}
      }
    }
    const hit=rays.intersectObject(land,false)[0]
    const area=hit&&districtAt(hit.point)
    return area && items.find(p=>p.layer==='district' && p.name===area)
  }
  let prev=''
  function update(pose,time,layers,area,highlight,chapter,camera,report,growth) {
    const {target,position,aspect}=pose
    const d=position.distanceTo(target)
    landmarks.visible=d<9
    const state=[...layers,area].join(',')
    paint.update(target.x,target.z,d,aspect,layers,area)
    route.update(time,d,layers,highlight,chapter)
    columns.update(report,growth)
    if(prev!==state || d<35 || buildings.root.visible) {
      buildings.update(target.x,target.z,d)
      cull(camera)
      if(buildings.root.visible)buildings.root.traverseVisible(m=>{
        if(m.material?.isMeshLambertMaterial)m.material.color.setHex(0x77d6e9)
      })
    }
    prev=state
    glow.visible=d>22
    glow.material.uniforms.time.value=time
    glow.material.uniforms.strength.value=T.MathUtils.smoothstep(d,22,65)
  }
  return {scene,items,pick,update,addMap:paint.addMap,addSite,dispose(){
    cancelAnimationFrame(warming)
    buildings.dispose();buildings.root.removeFromParent();paint.dispose();release(scene)
  }}
}
