import mascot from '../assets/whale-kit.glb?url'
import whaleAvatar from '../assets/whale-avatar.webp'
import { personFor } from './roster.js'

// Vite 只登记文件地址。进入校区总览时不预取角色模型。
const files=import.meta.glob('../assets/students/*.glb',{eager:true,query:'?url',import:'default'})
const covers=import.meta.glob('../assets/portraits/*.webp',{eager:true,import:'default'})
export function portrait(id){
  return id==='whale'?whaleAvatar:covers['../assets/portraits/'+id+'.webp']
}
export async function fetchKit(id,signal){
  const path=personFor(id).id
  const response=await fetch(path==='whale'?mascot:files['../assets/students/'+path+'.glb'],{signal})
  if(!response.ok)throw new Error('角色资源不可用')
  return response.arrayBuffer()
}
