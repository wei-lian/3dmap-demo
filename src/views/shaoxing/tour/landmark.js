import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial } from 'three'

// 市域从同一个米制模型中保留屋顶、院墙、河面、桥坡等远看可见的大面。
// 不把每一根窗棂和笔杆重复放进城市，也不改动步行时的可见性或碰撞网格。
export function aerialGeometry(root,id) {
  const position=[],color=[],parts=[]
  for(const part of root.children) {
    if(!part.visible||part.isInstancedMesh||part.name.startsWith('乌篷船'))continue
    if(id==='street'&&!/沿街商铺|背街民居/.test(part.name))continue
    const attr=part.geometry.attributes,p=attr.position.array,n=attr.normal.array,c=attr.color.array
    const minArea=id==='street'?3:id==='luxun'?1.5:/桥|主孔|月梁|坡/.test(part.name)?.18:.65
    for(let i=0;i<p.length;i+=9) {
      if(n[i+1]<-.15||Math.max(p[i+1],p[i+4],p[i+7])<.015)continue
      const a=p[i+3]-p[i],b=p[i+4]-p[i+1],u=p[i+5]-p[i+2]
      const d=p[i+6]-p[i],e=p[i+7]-p[i+1],v=p[i+8]-p[i+2]
      const area4=(b*v-u*e)**2+(u*d-a*v)**2+(a*e-b*d)**2
      if(area4<4*minArea**2)continue
      const bright=.6+.42*n[i+1]-.18*n[i]+.14*n[i+2]
      const tint=.17*c[i]+.7*c[i+1]+.13*c[i+2]
      const r=bright*(19+97*tint),g=bright*(43+148*tint),blue=bright*(58+141*tint)
      for(let j=i;j<i+9;j+=3) {
        position.push(p[j],p[j+1],p[j+2])
        color.push(r,g,blue)
      }
    }
    if(id==='street')parts.push({name:part.name,end:position.length/9})
  }
  return {position:new Float32Array(position),color:new Uint8ClampedArray(color),parts,yaw:root.rotation.y}
}

export function cityLandmark(raw,point,id,altitude) {
  const geo=new BufferGeometry()
  geo.setAttribute('position',new BufferAttribute(raw.position,3))
  geo.setAttribute('color',new BufferAttribute(new Uint8Array(raw.color.buffer),3,true))
  const mesh=new Mesh(geo,new MeshBasicMaterial({vertexColors:true}))
  mesh.name=id
  mesh.userData.parts=raw.parts
  mesh.position.set(point[0],altitude+.00045,point[1])
  mesh.rotation.y=raw.yaw
  mesh.scale.setScalar(.001)
  return mesh
}
