import * as T from 'three'
import { noise } from './landscape.js'
import { grove } from './grove.js'
import { blockPrototype, cityBlocks, grade } from './city-blocks.js'
import { reserved } from './local-sites.js'
import { landWindow } from './street-plan.js'
import { release } from './viewer.js'
import { planActivity } from '../city-life/plan-activity.js'
import { woodland } from './woodland.js'
import { districtFurniture } from './district-furniture.js'
import { campusBuildings } from './district-buildings.js'

// 在离屏画布标出道路和水系禁种区。其余碰撞只查小范围像元，避免逐树遍历全市轮廓。
function occupancy(area,limit) {
  const canvas=document.createElement('canvas')
  const unit=limit>1500?4:2,n=Math.ceil(2*limit/unit)
  canvas.width=canvas.height=n
  const ctx=canvas.getContext('2d')
  ctx.scale(1/unit,1/unit);ctx.translate(limit,limit)
  ctx.lineCap='round'
  for(const rings of area.water){
    ctx.beginPath()
    for(const ring of rings){
      ctx.moveTo(...ring[0])
      for(const p of ring)ctx.lineTo(...p)
      ctx.closePath()
    }
    ctx.fill('evenodd')
  }
  for(const s of [...area.streams,...area.streets]){
    ctx.lineWidth=2*s.half+2
    ctx.beginPath();ctx.moveTo(s.ax,s.az);ctx.lineTo(s.bx,s.bz);ctx.stroke()
  }
  const grid=ctx.getImageData(0,0,n,n).data
  return (x,z,r,mark=false)=>{
    const l=Math.floor((x-r+limit)/unit),t=Math.floor((z-r+limit)/unit)
    const right=Math.floor((x+r+limit)/unit),bottom=Math.floor((z+r+limit)/unit)
    if(l<0||t<0||right>=n||bottom>=n)return true
    for(let j=t;j<=bottom;j++)for(let i=l;i<=right;i++){
      const key=(i+j*n)*4+3
      if(mark)grid[key]=255
      else if(grid[key]>90)return true
    }
    return false
  }
}

// 市域近景和街区远景共用布置：先占用测绘轮廓与存量建筑，再沿道路补空地和林带。
export function districtDetails(area,limit,buildings,blocks,coverAt,exclude=0) {
  const {x,z,streets}=area
  const occupied=occupancy(area,limit),trees=[],houses=[],sites=[],furniture=[]
  const outside=(a,b,r)=>Math.max(Math.abs(a),Math.abs(b))>exclude+r||!exclude
  const inRange=(a,b)=>Math.max(Math.abs(a),Math.abs(b))<limit
  const protectedSite=(a,b,r)=>!exclude&&reserved((a+x)/1000,(b+z)/1000,r/1000)
  function home(a,b,w,d,h,yaw,kind,source,ring){
    const r=Math.max(w,d)*.5
    if(!inRange(a,b)||!outside(a,b,r)||protectedSite(a,b,r))return
    if(!source&&occupied(a,b,r+1))return
    occupied(a,b,r,true)
    const c=Math.cos(yaw),s=Math.sin(yaw)
    sites.push({ring:ring||[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]]
      .map(([u,v])=>[a+c*u+s*v,b-s*u+c*v])})
    if(!source||exclude)houses.push([a,b,w,d,h,yaw,kind])
  }
  for(const [h,pts] of buildings){
    if(!inRange(pts[0]-x,pts[1]-z))continue
    let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity
    for(let i=0;i<pts.length;i+=2){
      l=Math.min(l,pts[i]);t=Math.min(t,pts[i+1]);r=Math.max(r,pts[i]);b=Math.max(b,pts[i+1])
    }
    const ring=[]
    for(let i=0;i+1<pts.length;i+=2)ring.push([pts[i]-x,pts[i+1]-z])
    home((l+r)/2-x,(t+b)/2-z,r-l,b-t,h||9,0,0,true,ring)
  }
  const bin=new DataView(blocks)
  for(let i=0;i<bin.byteLength;i+=16){
    const a=bin.getInt32(i,true)-x,b=bin.getInt32(i+4,true)-z
    if(!inRange(a,b))continue
    home(a,b,bin.getUint8(i+8),bin.getUint8(i+9),bin.getUint8(i+10),-bin.getInt16(i+12,true)/10000,bin.getUint8(i+11),true)
  }
  function tree(a,b,seed,tall){
    if(!outside(a,b,3)||occupied(a,b,1.1)||protectedSite(a,b,3.5))return
    const h=(tall?6.6:4.4)+noise(seed,66)*(tall?7:4)
    trees.push([a,b,h,.82+noise(seed,26)*.42,[0x608644,0x729251,0x437651,0x87a257][seed&3]])
    occupied(a,b,1.3,true)
  }
  for(const p of streets){
    if(p.rank<2||p.rank>5||p.length<11)continue
    const key=Math.round(x+p.ax)+37*Math.round(z+p.az)
    const yaw=Math.atan2(-p.v,p.u)
    for(const k of [-1,1])for(let t=7;t<p.length-5;t+=18){
      const seed=key+Math.round(t*k)
      const [a,b]=p.point(t,k*(p.half+14+noise(seed,14)*5))
      const kind=coverAt?.(a+x,b+z)
      if((kind===4||!kind&&noise(key+k,Math.floor(t/88))>.39)&&noise(seed,53)>.21){
        home(a,b,10+noise(seed,24)*3,8+noise(seed,85)*2,6.8+Math.floor(noise(seed,33)*3)*2.5,yaw,0,false)
      }
      if(kind===4&&noise(seed,61)>.45){
        const [u,v]=p.point(t,k*(p.half+43+noise(seed,63)*10))
        if(coverAt(u+x,v+z)===4)home(u,v,16+noise(seed,72)*8,11,9+Math.floor(noise(seed,13)*5)*3.2,yaw,0,false)
      }
    }
  }
  // 灯杆、座椅和垃圾桶留在路肩外侧，先占位再布置行道树。
  for(const p of streets){
    if(p.rank<1||p.rank>4||p.length<18)continue
    const seed=Math.round(x+p.ax)+71*Math.round(z+p.az)
    const yaw=Math.atan2(-p.v,p.u)
    for(let t=p.length<42?p.length/2:12;t<p.length-4;t+=42){
      const k=(Math.floor(t/42)+seed)&1?1:-1
      const [a,b]=p.point(t,k*(p.half+5.5))
      if(!outside(a,b,2)||occupied(a,b,1.2)||protectedSite(a,b,2))continue
      const kind=p.rank>=3&&noise(seed,Math.round(t))>.79?'bench':'lamp'
      furniture.push([a,b,yaw+(k>0?Math.PI:0),kind])
      occupied(a,b,kind==='bench'?1.5:.8,true)
      if(kind==='bench'){
        const [u,v]=p.point(Math.min(p.length-1,t+2.5),k*(p.half+5.5))
        if(!occupied(u,v,.55)&&!protectedSite(u,v,1)){
          furniture.push([u,v,yaw,'bin']);occupied(u,v,.6,true)
        }
      }
    }
  }
  for(const p of streets){
    if(p.rank>5||p.rank<1||p.length<10)continue
    const gap=exclude?23:13
    for(let t=4;t<p.length;t+=gap)for(const k of [-1,1]){
      const [a,b]=p.point(t,(p.half+(exclude?5.4:4.2))*k)
      tree(a,b,Math.round(71*a+89*b),false)
    }
  }
  // 用绝对坐标决定林斑和树高，移动窗口后相邻区域不会重新洗牌。
  const grid=exclude?23:13
  for(let i=Math.floor((x-limit)/grid);i<(x+limit)/grid;i++){
    for(let j=Math.floor((z-limit)/grid);j<(z+limit)/grid;j++){
      const a=(i+noise(i,j)*.91)*grid-x,b=(j+noise(j,i)*.91)*grid-z
      if(!outside(a,b,3))continue
      const wood=coverAt?.(x+a,z+b)===1
      const grove=noise(Math.floor(i/4),Math.floor(j/4))>.88
      if(noise(i,j-40)<(wood?.55:grove?.36:.027))tree(a,b,i+19*j,wood)
    }
  }
  return {trees,houses,sites,furniture}
}

// 复用同类建筑的几何和材质。外景以米为单位，市域父节点会再换算为千米。
export function districtMeshes({trees,houses,furniture=[]},elevation) {
  const root=grove(trees.map(([x,z,h,w,ink])=>[x,elevation(x,z),z,h,w,ink]))
  const styles={house:[],factory:[],tower:[]}
  for(const row of houses)styles[row[6]===2?'factory':row[4]>17?'tower':'house'].push(row)
  for(const [type,items] of Object.entries(styles)){
    if(!items.length)continue
    const mesh=new T.InstancedMesh(blockPrototype(type),new T.MeshLambertMaterial({vertexColors:true}),items.length)
    const mat=new T.Matrix4(),scale=new T.Vector3()
    for(const [i,[x,z,w,d,h,yaw]] of items.entries()){
      mesh.setMatrixAt(i,mat.makeRotationY(yaw).scale(scale.set(w,h,d)).setPosition(x,elevation(x,z),z))
    }
    mesh.name='街区轮廓 · '+type
    root.add(mesh)
  }
  if(furniture.length)root.add(districtFurniture(furniture,elevation))
  return root
}

// 把批量投影贴在坡面上，市域浏览不需要开启覆盖全城的实时阴影。
function contactShadows(rows,elevation){
  const {houses,trees}=rows
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=64
  const ctx=canvas.getContext('2d')
  const falloff=ctx.createRadialGradient(32,32,9,32,32,32)
  falloff.addColorStop(0,'#fff')
  falloff.addColorStop(.58,'#fffb')
  falloff.addColorStop(1,'#fff0')
  ctx.fillStyle=falloff
  ctx.fillRect(0,0,64,64)
  const mesh=new T.InstancedMesh(new T.PlaneGeometry().rotateX(-Math.PI/2),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(canvas),color:0x23372b,transparent:true,opacity:.46,
    depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
  }),trees.length+houses.length)
  const m=new T.Matrix4(),s=new T.Vector3()
  let i=0
  function stamp(x,z,w,d,h,yaw){
    x+=.23*h;z-=.19*h
    const y=elevation(x,z),dx=elevation(x+1,z)-y,dz=elevation(x,z+1)-y
    m.makeRotationY(yaw).scale(s.set(w,1,d))
    const e=m.elements
    e[1]=dx*e[0]+dz*e[2]
    e[9]=dx*e[8]+dz*e[10]
    mesh.setMatrixAt(i++,m.setPosition(x,y+.46,z))
  }
  for(const [x,z,w,d,h,yaw] of houses)stamp(x,z,w*1.91,d*1.9,h,yaw)
  for(const [x,z,h,w] of trees)stamp(x,z,h*w*1.56,h*w*1.13,h,.7)
  return mesh
}

// 镜头停稳后再生成附近的林带和稀疏街坊。窗口移动到边缘才换批次，始终只保留一组。
export function cityScenery(homes,terrain,blocks,invalidate,wood){
  const base=cityBlocks(homes,terrain.height,blocks)
  const forest=wood?woodland(wood,terrain.height):null
  if(forest)base.root.add(forest.root)
  let active,activity,timer,center,pending,kit,kitModule,kitLayer,kitBuildings,kitRequest,disposed=false
  const abort=new AbortController()
  function requestKit(){
    if(kitRequest||typeof document==='undefined')return
    kitRequest=import('../city-life/campus-kit.js').then(async m=>{
      const loaded=await m.loadCampusCityKit(abort.signal)
      if(disposed){loaded.dispose();return}
      kitModule=m;kit=loaded
      center=null
      invalidate()
    }).catch(e=>{if(!disposed)console.warn('园区街景模型加载失败，使用基础设施模型',e)})
  }
  function clearKitLayer(){
    for(const layer of [kitLayer,kitBuildings])if(layer){
      layer.root.removeFromParent()
      layer.dispose()
    }
    kitLayer=kitBuildings=null
  }
  function clearPending(){
    clearTimeout(timer)
    pending=null
  }
  function hide(){
    clearPending()
    base.root.visible=false
  }
  function updateLife(distance,playing){
    if(!activity)return false
    const near=distance<.9
    activity.root.visible=near
    activity.update(performance.now()/1000,!playing||!near)
    return near&&playing
  }
  function update(x,z,distance,playing=true){
    const preparing=base.update(x,z,distance)
    const growing=(forest?.update(x,z,distance)||false)||preparing
    if(distance>2.3){
      clearPending()
      if(active)active.visible=false
      return growing
    }
    requestKit()
    const a=x*1000,b=z*1000
    const close=pt=>pt&&Math.max(Math.abs(a-pt[0]),Math.abs(b-pt[1]))<(distance<.9?145:340)
    if(close(center)){
      clearPending()
      active.visible=true
      kitLayer?.update({x:a-center[0],y:distance*1000,z:b-center[1]},220,1700)
      kitBuildings?.update({x:a-center[0],y:distance*1000,z:b-center[1]})
      return updateLife(distance,playing)||growing
    }
    if(close(pending))return updateLife(distance,playing)||growing
    clearPending()
    pending=[a,b]
    timer=setTimeout(()=>{
      const region=landWindow(terrain.data,a,b,1100)
      const rows=districtDetails(region,1100,homes,blocks,terrain.data.coverAt)
      const elevation=(u,v)=>grade((u+a)/1000,(v+b)/1000,terrain.height).y*1000
      let placements=[],renderHouses=rows.houses,nextBuildings
      if(kit){
        try{
          const selected=campusBuildings(rows.houses,kit,[a,b],elevation)
          if(selected.placements.length){
            nextBuildings=kitModule.createCampusCityLayer(kit,selected.placements)
            nextBuildings.update({x:0,y:distance*1000,z:0})
            renderHouses=selected.remaining
          }
        }catch(e){
          nextBuildings?.dispose()
          nextBuildings=null
          console.warn('园区建筑模型不可用，使用原街坊模型',e)
        }
        placements=rows.furniture.map(([x,z,angle,kind])=>({x,z,angle,y:elevation(x,z),name:kind==='lamp'?'lantern':kind}))
        // 靠近观察点的部分树木使用园区树种，其余沿用轻量林带。
        rows.trees=rows.trees.filter(([x,z,h,w],i)=>{
          if(Math.hypot(x,z)>210||i%3!==0)return true
          const name=['camphor','ginkgo','cedar'][Math.abs(Math.round(x+z))%3]
          const size=kit.get(name).bounds.getSize(new T.Vector3())
          const sx=h*w/Math.max(size.x,size.z),sy=h/size.y
          placements.push({name,x,z,y:elevation(x,z),angle:i*2.4,sx,sy,sz:sx})
          return false
        })
      }
      const next=districtMeshes({...rows,houses:renderHouses,furniture:kit?[]:rows.furniture},elevation)
      if(rows.houses.length||rows.trees.length)next.add(contactShadows(rows,elevation))
      next.position.set(x,0,z)
      next.scale.setScalar(.001)
      activity?.dispose()
      clearKitLayer()
      release(active)
      active=next
      kitBuildings=nextBuildings
      if(kitBuildings)next.add(kitBuildings.root)
      if(kit&&placements.length){
        kitLayer=kitModule.createCampusCityLayer(kit,placements)
        next.add(kitLayer.root)
        kitLayer.update({x:0,y:distance*1000,z:0},220,1700)
      }
      // Use the same metre-based coordinates and actual building footprints
      // as the district meshes. Ground height follows the atlas triangle grid.
      const plan={...region,sites:rows.sites,keepClear:(u,v)=>region.wet(u,v)}
      activity=planActivity(plan,(u,v)=>elevation(u,v)+.045)
      activity.root.visible=false
      next.add(activity.root)
      center=pending
      pending=null
      base.root.add(next)
      invalidate()
    },145)
    return updateLife(distance,playing)||growing
  }
  return {root:base.root,update,hide,invalidate,dispose(){
    disposed=true;abort.abort()
    clearPending()
    activity?.dispose()
    clearKitLayer()
    kit?.dispose()
    release(active)
    forest?.dispose()
    base.dispose()
  }}
}
