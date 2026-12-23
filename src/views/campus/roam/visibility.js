import { Box3, Frustum, Matrix4, Vector3 } from 'three'

// 只对大范围静态网格建立视锥裁剪分块，保存原始索引。每个面只归一块，按三个顶点的完整包围盒检测。
export function staticChunks(mesh,span){
  const geometry=mesh.geometry
  const {index,attributes:{position}}=geometry
  const original=index.array.slice(),bins=new Map()
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  for(let i=0;i<original.length;i+=3){
    a.fromBufferAttribute(position,original[i])
    b.fromBufferAttribute(position,original[i+1])
    c.fromBufferAttribute(position,original[i+2])
    const x=Math.floor((a.x+b.x+c.x)/(3*span)),z=Math.floor((a.z+b.z+c.z)/(3*span))
    const key=x*8192+z
    if(!bins.has(key))bins.set(key,{box:new Box3(),indices:[]})
    const bucket=bins.get(key)
    bucket.indices.push(original[i],original[i+1],original[i+2])
    bucket.box.expandByPoint(a).expandByPoint(b).expandByPoint(c)
  }
  const matrix=mesh.matrixWorld.clone()
  if(mesh.isInstancedMesh){
    const transform=new Matrix4()
    mesh.getMatrixAt(0,transform)
    matrix.multiply(transform)
  }
  const groups=Array.from(bins.values(),({box,indices})=>({
    box:box.applyMatrix4(matrix),indices:new original.constructor(indices),visible:true
  }))
  const {start,count}=geometry.drawRange
  let filtered=false
  function restore(){
    if(!filtered)return
    index.array.set(original)
    index.clearUpdateRanges()
    index.needsUpdate=true
    geometry.setDrawRange(start,count)
    for(const group of groups)group.visible=true
    filtered=false
  }
  function trim(frustum){
    let changed=false
    for(const group of groups){
      const visible=frustum.intersectsBox(group.box)
      if(visible!==group.visible)changed=true
      group.visible=visible
    }
    if(!changed)return
    let end=0
    for(const group of groups){
      if(!group.visible)continue
      index.array.set(group.indices,end)
      end+=group.indices.length
    }
    geometry.setDrawRange(0,end)
    index.clearUpdateRanges()
    if(end>0)index.addUpdateRange(0,end)
    index.needsUpdate=true
    filtered=true
  }
  return {restore,trim}
}

// 漫游时剔除身后与视距外的街坊。切回鸟瞰、重算太阳阴影前完整还原，不影响业务拾取。
export function walkingVisibility(terrain){
  const batches=[],frustum=new Frustum(),view=new Matrix4(),previous=new Matrix4()
  terrain.updateMatrixWorld()
  terrain.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.geometry.index)return
    const whole=mesh.isInstancedMesh&&/^(grounds|academic|residential|sports_center) · /.test(mesh.name)
    const broad=['树荫','街坊与远山','街区道路和桥梁','街区立面','街区屋顶','街区夜灯'].includes(mesh.name)
    if(whole||broad)batches.push(staticChunks(mesh,whole||mesh.name==='树荫'?34:155))
  })
  function update(camera){
    view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    if(view.equals(previous))return
    previous.copy(view)
    frustum.setFromProjectionMatrix(view)
    for(const batch of batches)batch.trim(frustum)
  }
  function restore(){
    previous.identity()
    for(const batch of batches)batch.restore()
  }
  return {update,restore}
}
