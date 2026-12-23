import { people,normalizeLook,outfitsFor,accessories } from './roster.js'
import { fetchKit } from './sources.js'
import { dressKit } from './costume.js'

// 同一人物只下载一次。分件串行生成，支持中途取消，避免多次解码贴图。
export async function exportLooks(choices,signal,progress){
  const jobs=choices.map(normalizeLook)
  const files={}
  let current,source
  for(const [i,look] of jobs.entries()){
    signal.throwIfAborted()
    progress(i,jobs.length)
    if(current!==look.id){
      source=await fetchKit(look.id,signal)
      current=look.id
    }
    const name=[look.id,look.outfit,look.accessory].join('-')+'.glb'
    files[name]=dressKit(source,look)
    await new Promise(resolve=>setTimeout(resolve,0))
  }
  signal.throwIfAborted()
  progress(jobs.length,jobs.length)
  if(jobs.length===1){
    const [filename,data]=Object.entries(files)[0]
    return {filename,blob:new Blob([data],{type:'model/gltf-binary'})}
  }
  const {zipSync,strToU8}=await import('three/addons/libs/fflate.module.js')
  signal.throwIfAborted()
  const index=jobs.map(j=>({
    ...j,name:people.find(p=>p.id===j.id).name,
    file:[j.id,j.outfit,j.accessory].join('-')+'.glb',
    clothing:outfitsFor(j.id)[j.outfit],detail:accessories[j.accessory]
  }))
  files['manifest.json']=strToU8(JSON.stringify(index,null,2))
  const notes=['GLB 2.0 · 单位为米。可在 Blender 导入 glTF 2.0，或在支持动画的 3D 查看器里打开。',
    '动作包含 Idle 待机、Walk 行走、Wave 挥手。行走为原地循环，需在场景中另行驱动前进。']
  if(jobs.some(j=>j.id!=='whale')){
    notes.push('Adult meshes based on MakeHuman HM08 and MakeHuman system assets (CC0).',
      'https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html')
  }
  if(jobs.some(j=>j.id==='whale'))notes.push('小蓝鲸为参考公司提供的形象制作的品牌角色，品牌形象权利归原权利人。')
  files['CREDITS.txt']=strToU8(notes.join('\n')+'\n')
  return {filename:'campus-characters-'+jobs.length+'.zip',blob:new Blob([zipSync(files,{level:0})],{type:'application/zip'})}
}

export function download({filename,blob}){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(blob)
  link.download=filename
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
