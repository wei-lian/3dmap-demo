import { Group, Raycaster } from 'three'
import { places, project, modelFor } from './places.js'
import { release } from './viewer.js'

// Oriented plan extents in metres. Reserve the actual model sites so apartment
// proxies never poke through a heritage building or its canal.
const sizes={luxun:[278,234,-.067],bazi:[118,92,.2],keqiao:[124,88],anchang:[144,70],xixiao:[72,126]}
export const planSize=id=>id==='street'?[640,640]:sizes[id]?.slice(0,2)||[120,90]
const parcels=places.map(p=>{
  const [x,z]=project(p)
  const [width,depth,yaw=0]=sizes[p.id]||[120,90]
  return {...p,x,z,w:width/2000,d:depth/2000,c:Math.cos(yaw+p.yaw),s:Math.sin(yaw+p.yaw)}
})

export function reserved(x,z,radius=0){
  return parcels.some(p=>{
    if(Math.abs(x-p.x)>.18+radius||Math.abs(z-p.z)>.18+radius)return false
    const a=(x-p.x)*p.c-(z-p.z)*p.s,b=(z-p.z)*p.c+(x-p.x)*p.s
    return Math.abs(a)<p.w+radius&&Math.abs(b)<p.d+radius
  })
}

// Local models remain in metres, and a parent transform converts 1 m to .001 km.
// Schedule after camera motion and bound the number of resident detailed meshes.
export function localSites(terrain,invalidate){
  const group=new Group(),resident=new Map()
  terrain.root.add(group)
  let last='',timer,version=0
  async function reconcile(list,key){
    for(const [id,root] of resident)if(!list.some(p=>p.id===id)){
      release(root);resident.delete(id)
    }
    for(const p of list){
      if(resident.has(p.id))continue
      const {root}=await modelFor(p.id)
      if(key!==version){release(root);return}
      let altitude=0
      for(const u of [-p.w,0,p.w])for(const v of [-p.d,0,p.d]){
        altitude=Math.max(altitude,terrain.height(p.x+u*p.c+v*p.s,p.z+v*p.c-u*p.s))
      }
      root.position.set(p.x,altitude+.00025,p.z)
      root.rotation.y+=p.yaw
      root.scale.setScalar(.001)
      group.add(root)
      resident.set(p.id,root)
      invalidate()
    }
  }
  function update(x,z,distance){
    const dist=p=>Math.hypot(p.x-x,p.z-z)
    const list=distance<6?parcels.filter(p=>dist(p)<distance*.85+.15).sort((a,b)=>dist(a)-dist(b)).slice(0,4):[]
    const name=list.map(p=>p.id).join('/')
    if(name===last)return
    last=name
    clearTimeout(timer)
    const key=++version
    timer=setTimeout(()=>reconcile(list,key).catch(e=>console.error('景区模型加载失败',e)),160)
  }
  function clear(){
    version++;last='';clearTimeout(timer)
    for(const item of resident.values())release(item)
    resident.clear()
  }
  // 放大后的景区本体也能点选，保留文字标记作为远距离入口。
  function pick(pointer,camera){
    if(!resident.size)return
    const ray=new Raycaster()
    ray.setFromCamera(pointer,camera)
    const hit=ray.intersectObject(group)[0]
    if(!hit)return
    for(const [id,root] of resident){
      if(root===hit.object.parent)return places.find(place=>place.id===id)
    }
  }
  return {update,clear,pick}
}
