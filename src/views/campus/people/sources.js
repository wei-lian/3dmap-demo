import mascot from '../assets/whale-kit.glb?url'
import whaleAvatar from '../assets/whale-avatar.webp'
import { personFor } from './roster.js'
import { modelCache } from './model-cache.js'

// Vite 只登记文件地址。进入校区总览时不预取角色模型。
const files=import.meta.glob(['../assets/students/*.glb','../assets/whale-*-kit.glb','../assets/luyou-kit.glb'],{eager:true,query:'?url',import:'default'})
const covers=import.meta.glob('../assets/portraits/*.webp',{eager:true,import:'default'})
export function portrait(id){
  return id==='whale'?whaleAvatar:covers['../assets/portraits/'+id+'.webp']
}
const bytes=modelCache(async (url,signal)=>{
  const response=await fetch(url,{signal})
  if(!response.ok)throw new Error('角色资源不可用')
  const data=await response.arrayBuffer()
  const header=new DataView(data)
  if(header.byteLength<28||header.getUint32(0,true)!==0x46546c67||header.getUint32(8,true)!==data.byteLength)
    throw new Error('角色文件不完整')
  return data
})
export async function fetchKit(id,signal){
  const p=personFor(id)
  const url=p.id==='whale'?mascot:files[p.gender?'../assets/students/'+p.id+'.glb':'../assets/'+p.id+'-kit.glb']
  if(!url)throw new Error('角色资源不可用')
  return bytes(url,signal)
}
