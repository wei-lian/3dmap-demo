import * as T from 'three'
import { leaves } from '../landscape-textures.js'
import { treePlacement } from '../site-plan.js'
import { randomStream } from '../district-layout.js'
import { entryBeds,turf } from '../nanshan/grounds.js'
import { unit } from '../nanshan/buildings.js'
import { gatePoint } from './ground.js'
import { staticChunks } from './visibility.js'

// 树冠表面补小簇枝叶。固定于树干和枝梢，转动镜头时叶片仍留在原处。
function clusters(){
  const vertices=[],normals=[],coords=[],colors=[],indices=[]
  function add(center,angle,tilt,w,h,color){
    const first=vertices.length/3
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      const depth=v*h*Math.sin(tilt)
      const x=u*w*Math.cos(angle)-depth*Math.sin(angle)
      const z=u*w*Math.sin(angle)+depth*Math.cos(angle)
      vertices.push(center.x+x,center.y+v*h*Math.cos(tilt),center.z+z)
      normals.push(.35*x/w,.93+.08*v,.35*z/w)
      coords.push((u+1)/2,(v+1)/2)
      const light=1+.24*v
      colors.push(color.r*light,color.g*light,color.b*light)
    }
    indices.push(first,first+1,first+2,first,first+2,first+3,first,first+2,first+1,first,first+3,first+2)
  }
  function finish(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(coords,2))
    g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
    g.setIndex(indices)
    g.normalizeNormals()
    return g
  }
  return {add,finish}
}

function leafCrown(geometry,kind){
  const set=clusters(),rng=randomStream(23263)
  const {position,color,normal}=geometry.attributes,seen=new Set()
  const center=new T.Vector3(),shade=new T.Color(),n=new T.Vector3()
  const broad=kind==='camphor'
  for(let i=0;i<position.count;i++){
    center.fromBufferAttribute(position,i)
    if(center.y<4.2)continue
    shade.fromBufferAttribute(color,i)
    if(shade.g<=shade.b*1.22||shade.g<shade.r*.81)continue
    n.fromBufferAttribute(normal,i)
    const key=center.toArray().map(v=>Math.round(v*2)).join(',')
    if(seen.has(key))continue
    seen.add(key)
    if(broad&&rng()<.37)continue
    const k=broad?1.65:kind==='grove'?2.38:1.14
    const r=k*(.67+.52*rng())
    const angle=Math.atan2(-n.x,n.z)
    shade.multiplyScalar(1.28+.44*rng())
    set.add(center,angle,(rng()-.43)*.96,r,r*1.05,shade)
    if(rng()<.61)set.add(center,angle+1.54,rng()*.88,r*.85,r,shade)
  }
  return set.finish()
}

// 保留原有绿篱内芯和柳树主干。利用其实际表面高度附加红叶、柳条和垂枝。
function borders(geometry){
  const set=clusters(),rng=randomStream(3179)
  const center=new T.Vector3(),shade=new T.Color()
  for(const row of entryBeds){
    for(let i=1;i<row.length;i++){
      const [u,v,w,h]=row[i],prev=row[i-1]
      for(let j=0;j<Math.ceil(w*4);j++){
        const t=rng(),s=rng()-.5
        const [x,z]=gatePoint(T.MathUtils.lerp(u,prev[0],t),T.MathUtils.lerp(v,prev[1],t)+s*w)
        const half=(.24+rng()*.29)*unit
        const height=turf+(h-(Math.abs(s)>.4?.18:.02)+.09*rng())*unit
        center.set(x,height,z)
        shade.set(['#98392f','#b85436','#832f23','#91352b','#8e482c'][j%5])
        set.add(center,rng()*6.28,rng()*1.45,half,half*.78,shade)
        set.add(center,rng()*6.28,1.17,half,half,shade)
      }
    }
  }
  if(geometry){
    const {position,color}=geometry.attributes
    const seen=new Set()
    for(let i=0;i<position.count;i++){
      shade.fromBufferAttribute(color,i)
      const key=shade.getHexString()
      if(!['7c9f4b','93b34a','9dbf5b','7ca444','91b94e'].includes(key))continue
      center.fromBufferAttribute(position,i)
      const id=center.toArray().map(v=>Math.round(v*2)).join(',')
      if(seen.has(id))continue
      seen.add(id)
      shade.multiplyScalar(.72+.35*rng())
      const h=.6+rng()*.54
      center.y-=.12
      set.add(center,rng()*6.28,rng()*.44-.22,.24+rng()*.32,h,shade)
      set.add(center,rng()*6.28,rng()*.36-.18,.34,h*.88,shade)
    }
  }
  return set.finish()
}

export function detailedPlants(scene,terrain,trees){
  const material=new T.MeshLambertMaterial({vertexColors:true,map:leaves(false),alphaTest:.36,alphaToCoverage:true})
  const group=new T.Group(),pose=new T.Object3D(),entries=[],frustum=new T.Frustum(),view=new T.Matrix4(),last=new T.Matrix4()
  group.name='近处枝叶'
  group.visible=false
  material.map.anisotropy=2
  for(const type of ['camphor','ginkgo','grove']){
    const source=terrain.children.find(o=>o.name===type+' · stone')
    if(!source)continue
    const placements=trees.filter(t=>t.name===type).map(t=>{
      const {x,y,z,sx,sy,sz,angle}=treePlacement(t)
      pose.position.set(x,y,z)
      pose.rotation.y=angle
      pose.scale.set(sx,sy,sz)
      pose.updateMatrix()
      return {matrix:pose.matrix.clone(),sphere:new T.Sphere(new T.Vector3(x,y+.68*t.h,z),.62*t.h)}
    })
    if(!placements.length)continue
    const mesh=new T.InstancedMesh(leafCrown(source.geometry,type),material,placements.length)
    mesh.name='叶簇 · '+type
    mesh.frustumCulled=false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    entries.push({mesh,placements})
    group.add(mesh)
  }
  const border=new T.Mesh(borders(terrain.getObjectByName('grounds · stone')?.geometry),material)
  border.name='正门绿篱与柳叶'
  group.add(border)
  scene.add(group)
  border.updateWorldMatrix(true,false)
  const foliage=staticChunks(border,10)
  function update(camera){
    group.visible=true
    view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    if(last.equals(view))return
    last.copy(view)
    frustum.setFromProjectionMatrix(view)
    foliage.trim(frustum)
    for(const {mesh,placements} of entries){
      let n=0
      for(const {matrix,sphere} of placements){
        if(camera.position.distanceToSquared(sphere.center)>80**2||!frustum.intersectsSphere(sphere))continue
        mesh.setMatrixAt(n++,matrix)
      }
      mesh.count=n
      mesh.visible=n>0
      if(n)mesh.instanceMatrix.needsUpdate=true
    }
  }
  function dispose(){
    group.removeFromParent()
    for(const mesh of group.children){
      mesh.geometry.dispose()
      if(mesh.isInstancedMesh)mesh.dispose()
    }
    material.map.dispose()
    material.dispose()
  }
  function hide(){
    group.visible=false
    foliage.restore()
    last.identity()
  }
  return {update,hide,dispose}
}
