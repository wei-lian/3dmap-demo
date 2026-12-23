import { normalizeLook } from './roster.js'

const align = size => Math.ceil(size/4)*4

// 母版中同一张脸的衣领、袖口可按服装独立遮挡。预览和实际导出使用同一规则。
export function wears(extras,look){
  const {uniform,accessory}=extras||{}
  return (!uniform||uniform.split(' ').includes(look.outfit))&&(!accessory||accessory===look.accessory)
}

// 只处理本站生成的 GLB 2.0 母版，避免重新烘焙蒙皮、材质、动画和纹理。
export function unpack(buffer){
  const h=new DataView(buffer)
  if(h.getUint32(0,true)!==0x46546c67||h.getUint32(4,true)!==2||
     h.getUint32(8,true)!==buffer.byteLength||h.getUint32(16,true)!==0x4e4f534a)throw new Error('角色文件错误')
  const length=h.getUint32(12,true)
  const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,length)))
  if(h.getUint32(24+length,true)!==0x004e4942||28+length+h.getUint32(20+length,true)!==buffer.byteLength)
    throw new Error('角色文件不完整')
  return {doc,bin:new Uint8Array(buffer,28+length)}
}

// 重建紧凑资源表，保留多个部位引用同一骨架、几何体或材质的关系。
function collect(doc,key,visit){
  const items=doc[key]||[],ids=new Map(),used=[]
  if(doc[key])doc[key]=used
  return index=>{
    if(index==null)return
    if(!ids.has(index)){
      const item=items[index]
      if(!item)throw new Error('找不到角色部件')
      ids.set(index,used.length)
      used.push(item)
      visit?.(item)
    }
    return ids.get(index)
  }
}
function compact(doc){
  const view=collect(doc,'bufferViews')
  const data=collect(doc,'accessors',a=>{
    if(a.bufferView!=null)a.bufferView=view(a.bufferView)
    // Blender 会只保存发生变化的裙摆顶点，稀疏索引和值是两个单独的数据区。
    if(a.sparse)for(const part of [a.sparse.indices,a.sparse.values])part.bufferView=view(part.bufferView)
  })
  const image=collect(doc,'images',i=>i.bufferView=view(i.bufferView))
  const texture=collect(doc,'textures',t=>t.source=image(t.source))
  const mat=collect(doc,'materials',m=>{
    const surface=m.pbrMetallicRoughness
    for(const map of [surface?.baseColorTexture,surface?.metallicRoughnessTexture,
      m.normalTexture,m.occlusionTexture,m.emissiveTexture]){
      if(map)map.index=texture(map.index)
    }
  })
  const mesh=collect(doc,'meshes',m=>{
    for(const p of m.primitives){
      for(const key in p.attributes)p.attributes[key]=data(p.attributes[key])
      for(const morph of p.targets||[])for(const key in morph)morph[key]=data(morph[key])
      p.indices=data(p.indices)
      p.material=mat(p.material)
    }
  })
  for(const n of doc.nodes)if(n.mesh!=null)n.mesh=mesh(n.mesh)
  for(const s of doc.skins||[])s.inverseBindMatrices=data(s.inverseBindMatrices)
  for(const a of doc.animations){
    const sampler=collect(a,'samplers',s=>{
      s.input=data(s.input)
      s.output=data(s.output)
    })
    for(const c of a.channels)c.sampler=sampler(c.sampler)
  }
}
function pack(doc,bin){
  let length=0
  const chunks=doc.bufferViews.map(v=>{
    const part=bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength)
    if(part.length!==v.byteLength)throw new Error('部件数据损坏')
    v.byteOffset=length
    length+=align(part.length)
    return part
  })
  doc.buffers[0].byteLength=length
  const json=new TextEncoder().encode(JSON.stringify(doc))
  const size=align(json.length),file=new Uint8Array(28+size+length)
  const header=new DataView(file.buffer)
  const write=(offset,value)=>header.setUint32(offset,value,true)
  write(0,0x46546c67)
  write(4,2)
  write(8,file.length)
  write(12,size)
  write(16,0x4e4f534a)
  file.set(json,20)
  file.fill(32,20+json.length,20+size)
  write(20+size,length)
  write(24+size,0x004e4942)
  chunks.forEach((chunk,i)=>file.set(chunk,28+size+doc.bufferViews[i].byteOffset))
  return file
}

// 保留动作及随迈步变形的裙摆。未选的衣服连同纹理从文件中剔除，普通查看器也不会叠穿。
export function dressKit(source,options){
  const look=normalizeLook(options)
  const {doc,bin}=unpack(source)
  const nodes=new Map()
  doc.nodes=doc.nodes.filter((n,i)=>{
    if(!wears(n.extras,look))return false
    nodes.set(i,nodes.size)
    if(n.extras?.uniform||n.extras?.accessory)delete n.scale
    return true
  })
  const remap=indices=>indices.filter(i=>nodes.has(i)).map(i=>nodes.get(i))
  for(const n of doc.nodes)if(n.children){
    n.children=remap(n.children)
    if(!n.children.length)delete n.children
  }
  for(const skin of doc.skins||[]){
    skin.skeleton=nodes.get(skin.skeleton)
    skin.joints=remap(skin.joints)
  }
  for(const a of doc.animations){
    a.channels=a.channels.filter(c=>nodes.has(c.target.node))
    for(const c of a.channels)c.target.node=nodes.get(c.target.node)
  }
  // 两种母版分别使用骨骼树和蒙皮根网格。按父子关系构造全部顶层节点。
  const children=new Set(doc.nodes.flatMap(n=>n.children||[]))
  const roots=doc.nodes.map((_,i)=>i).filter(i=>!children.has(i))
  doc.scenes=[{name:look.id,nodes:roots,extras:{...look}}]
  doc.scene=0
  compact(doc)
  return pack(doc,bin)
}
