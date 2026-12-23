import { personFor,normalizeLook,outfitsFor,accessoriesFor,isWhale,isScholar,campusClips,scholarClips } from './roster.js'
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
    ...j,name:personFor(j.id).name,form:personFor(j.id).form,
    clips:isScholar(j.id)?scholarClips:campusClips,
    file:[j.id,j.outfit,j.accessory].join('-')+'.glb',
    clothing:outfitsFor(j.id)[j.outfit],detail:accessoriesFor(j.id)[j.accessory]
  }))
  files['manifest.json']=strToU8(JSON.stringify(index,null,2))
  const notes=['GLB 2.0 · 单位为米。可在 Blender 导入 glTF 2.0，或在支持动画的 3D 查看器里打开。',
    '校园角色包含 Idle 待机、Walk 行走、Wave 挥手、Run 跑步、Bow 鞠躬。步行和跑步为原地循环，需在场景中另行驱动前进。']
  if(jobs.some(j=>isScholar(j.id)))notes.push('陆游来自用户提供的持书角色，保留原始尺寸与四段动作，长衫提亮原有梅花卷云暗纹。Idle 为待机，Nod 为点头，Walk 为原地行走，WalkForward 每轮前进 0.36 米。')
  if(jobs.some(j=>personFor(j.id).gender)){
    notes.push('Adult meshes based on MakeHuman HM08 and MakeHuman system assets (CC0).',
      'https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html')
  }
  if(jobs.some(j=>isWhale(j.id)))notes.push('小蓝鲸为参考公司提供的形象制作的品牌角色，品牌形象权利归原权利人。衣纹及织物法线包含在 GLB 中。')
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
