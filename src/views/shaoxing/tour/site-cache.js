import * as T from 'three'
import { planSize } from '../local-sites.js'

export function unpackGroup({name,position,yaw,materials,parts,inscriptions,inset}) {
  const root=new T.Group()
  root.name=name;root.rotation.y=yaw
  root.position.fromArray(position)
  if(inscriptions)root.userData.inscriptions=inscriptions
  if(inset)root.userData.inset=inset
  // 烘焙的石材和木墙不需要每像素金属高光，保留原顶点色和阴影。
  const paints=materials.map(({roughness,...o})=>new T.MeshLambertMaterial(o))
  for(const part of parts) {
    const {instances,tints,attributes,material,name,visible,castShadow,receiveShadow,renderOrder}=part
    const geo=new T.BufferGeometry()
    for(const [key,{array,size}] of attributes)geo.setAttribute(key,new T.BufferAttribute(array,size))
    const mesh=instances?new T.InstancedMesh(geo,paints[material],instances.array.length/16):new T.Mesh(geo,paints[material])
    if(instances)mesh.instanceMatrix=new T.InstancedBufferAttribute(instances.array,16)
    if(tints)mesh.instanceColor=new T.InstancedBufferAttribute(tints.array,3)
    if(part.cells)mesh.userData.cells=part.cells
    Object.assign(mesh,{name,visible,castShadow,receiveShadow,renderOrder})
    root.add(mesh)
  }
  root.updateMatrixWorld()
  return root
}

// 后台依次生成两个景区。每次只把正在参观的一处上传至 GPU，离场即释放材质与显存。
export function siteCache({geo,script,homes,blocks,cover},signal,first,city) {
  const order=first==='bazi'?['bazi','luxun']:['luxun','bazi']
  const extent=Object.fromEntries([...order,'street'].map(k=>[k,planSize(k)]))
  const input={data:geo.data,homes,blocks,cover,extent,street:script.frames.street}
  const jobs=new Map()
  let worker,fallback=false
  for (const id of order) {
    let resolve
    const promise=new Promise(done=>{resolve=done})
    jobs.set(id,{promise,resolve})
  }
  function deliver(data) {
    if(data.done){worker?.terminate();worker=null;return}
    if(data.bitmap){
      if(signal.aborted) data.bitmap.close()
      else city.addMap(data)
      return
    }
    const slot=jobs.get(data.id)
    if(slot){
      if(data.groups)city.addSite(data.id,data.groups)
      slot.resolve(data);slot.ready=true
    }
  }
  function close(){
    worker?.terminate();worker=null
    for(const slot of jobs.values())slot.resolve(null)
    jobs.clear()
  }
  signal.addEventListener('abort',close,{once:true})
  try {
    worker=new Worker(new URL('./builder.worker.js',import.meta.url),{type:'module'})
    worker.onmessage=({data})=>deliver(data)
    worker.onerror=e=>{
      e.preventDefault()
      fallback=true
      worker?.terminate();worker=null
      for(const slot of jobs.values())if(!slot.ready)slot.resolve(null)
    }
    worker.postMessage({order,input})
  }catch{
    fallback=true;worker?.terminate();worker=null
  }
  return async id=>{
    signal.throwIfAborted()
    const job=jobs.get(id)
    if(!job)throw new Error('未配置近景 · '+id)
    const result=fallback&&!job.ready?null:await job.promise
    signal.throwIfAborted()
    if(result?.error)throw new Error(result.error)
    if(!result&&!job.local){
      const {bakeSite}=await import('./site-builder.js')
      signal.throwIfAborted()
      job.local=bakeSite(id,input).groups
      city.addSite(id,job.local)
    }
    const raw=result?.groups||job.local
    return Object.fromEntries(Object.entries(raw).map(([name,g])=>[name,unpackGroup(g)]))
  }
}
