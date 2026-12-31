import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// 小型街道设施以米建模，每种设施合并后实例化。
function fixture(kind){
  const pieces=[]
  function part(geo,x,y,z,color){
    geo.translate(x,y,z)
    const g=geo.index?geo.toNonIndexed():geo
    if(g!==geo)geo.dispose()
    const ink=new T.Color(color),rgb=[]
    for(let i=0;i<g.attributes.position.count;i++)rgb.push(ink.r,ink.g,ink.b)
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    pieces.push(g)
  }
  const box=(w,h,d,x,y,z,c)=>part(new T.BoxGeometry(w,h,d),x,y,z,c)
  const metal=0x485b59,wood=0x896a46
  if(kind==='lamp'){
    part(new T.CylinderGeometry(.07,.115,5.7,6),0,2.85,0,metal)
    part(new T.CylinderGeometry(.19,.23,.22,8),0,.11,0,metal)
    box(.10,.10,1.24,0,5.57,.55,metal)
    box(.36,.16,.74,0,5.49,1.12,0x64706a)
    box(.26,.025,.53,0,5.402,1.12,0xe0d8ab)
  }else if(kind==='bench'){
    for(const x of [-.68,.68]){
      box(.09,.46,.45,x,.23,0,metal)
      box(.06,.6,.06,x,.63,-.22,metal)
    }
    for(const z of [-.16,0,.16])box(1.75,.065,.135,0,.48,z,wood)
    for(const y of [.74,.94])box(1.75,.14,.06,0,y,-.22,wood)
  }else{
    part(new T.CylinderGeometry(.27,.24,.85,8),0,.425,0,0x4e7263)
    part(new T.CylinderGeometry(.30,.30,.10,8),0,.88,0,metal)
    box(.24,.04,.13,0,.942,0,0x273c38)
  }
  const result=mergeGeometries(pieces)
  pieces.forEach(p=>p.dispose())
  return result
}

export function districtFurniture(rows,elevation){
  const root=new T.Group(),material=new T.MeshLambertMaterial({vertexColors:true})
  const matrix=new T.Matrix4()
  for(const kind of ['lamp','bench','bin']){
    const list=rows.filter(r=>r[3]===kind)
    if(!list.length)continue
    const mesh=new T.InstancedMesh(fixture(kind),material,list.length)
    mesh.name='街道设施 · '+kind
    for(const [i,[x,z,yaw]] of list.entries()){
      mesh.setMatrixAt(i,matrix.makeRotationY(yaw).setPosition(x,elevation(x,z),z))
    }
    root.add(mesh)
  }
  return root
}
