import { Vector3 } from 'three'
import { luxunQuarter } from '../models/old-luxun.js'
import { baziBridge } from '../models/old-bridge.js'
import { drawFleet } from './wupeng.js'
import { northBank } from './north-bank.js'
import { places } from '../places.js'
import { neighbourhood } from '../street-plan.js'
import { streetModel } from '../street.js'
import { surroundings } from '../surroundings.js'
import { dressStreet,keepClear } from './streetscape.js'
import { roadDrawing } from './road-inset.js'
import { triangleCells } from './visibility.js'
import { aerialGeometry } from './landmark.js'
import { coverSampler,districtCover } from '../landscape.js'

function streetFrame({street,data,homes,blocks,cover,extent},model) {
  const {roads,origin,links}=street
  const road={name:roads[0],paths:[links[0]],rank:4}
  const plan=neighbourhood(road,data,homes,blocks,origin)
  if(cover)plan.cover=districtCover(data.roads,coverSampler(cover))
  const inverse=model.matrixWorld.clone().invert()
  const inside=(x,z)=>{
    const p=new Vector3(x,0,z).applyMatrix4(inverse)
    return Math.abs(p.x)<extent.luxun[0]/2+1&&Math.abs(p.z)<extent.luxun[1]/2+2
  }
  plan.sites=plan.sites.filter(s=>!inside(s.cx,s.cz)&&!s.ring.some(p=>inside(...p)))
  plan.signedJunction=true
  plan.keepClear=keepClear
  const {root,center}=streetModel(road,plan,dressStreet)
  root.userData.inset=roadDrawing(plan)
  const around=surroundings({id:'street',center},root,extent.street,data,homes,blocks)
  return {road:root,around}
}

// 仅传递本项目的静态、顶点着色网格与实例矩阵。大数组直接转移所有权，
// 不转 JSON 或序列化完整 Three 对象，避免一份顶点表占两次工作内存。
function pack(group,buffers,size) {
  const materials=[],order=[]
  function take(attr){
    if(!attr)return
    if(!buffers.includes(attr.array.buffer))buffers.push(attr.array.buffer)
    return {array:attr.array,size:attr.itemSize}
  }
  const parts=group.children.map(m=>{
    if(!m.isMesh || m.geometry.index || m.children.length || !m.material.isMeshStandardMaterial)
      throw new Error('近景模型结构已变更 · '+m.name)
    const mat=m.material
    if(!order.includes(mat)){
      order.push(mat)
      const {roughness,vertexColors,polygonOffset,polygonOffsetUnits,polygonOffsetFactor,side}=mat
      materials.push({roughness,vertexColors,polygonOffset,polygonOffsetUnits,polygonOffsetFactor,side})
    }
    const attributes=Object.entries(m.geometry.attributes).map(([key,a])=>[key,take(a)])
    const cells=triangleCells(m,size)
    if(cells)buffers.push(cells.order.buffer)
    const {name,visible,castShadow,receiveShadow,renderOrder}=m
    return {name,visible,castShadow,receiveShadow,renderOrder,attributes,cells,material:order.indexOf(mat),
      instances:take(m.instanceMatrix),tints:take(m.instanceColor)}
  })
  return {name:group.name,position:group.position.toArray(),yaw:group.rotation.y,materials,parts,
    inscriptions:group.userData.inscriptions,inset:group.userData.inset}
}

export function bakeSite(id,input) {
  if(!['bazi','luxun'].includes(id))throw new RangeError('缺少巡游近景模型 · '+id)
  const root=id==='bazi'?baziBridge({fleet:drawFleet}):luxunQuarter({roadView:true})
  const {data,homes,blocks,extent,street}=input
  let context
  if(id==='luxun') {
    root.position.fromArray(street.luxunOffset)
    root.updateMatrixWorld()
    context=streetFrame(input,root)
  } else {
    context={around:surroundings(places.find(p=>p.id===id),root,extent[id],data,homes,blocks,id==='bazi'?northBank:undefined)}
  }
  const buffers=[],groups={}
  for(const [name,group] of Object.entries({root,...context}))groups[name]=pack(group,buffers,name==='root'?id==='luxun'?22:13:32)
  for(const [key,group] of Object.entries({root,road:context.road}))if(group){
    const aerial=aerialGeometry(group,key==='road'?'street':id)
    groups[key].aerial=aerial
    buffers.push(aerial.position.buffer,aerial.color.buffer)
  }
  return {groups,buffers}
}
