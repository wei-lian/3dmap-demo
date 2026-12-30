import { Box3, BufferAttribute, DynamicDrawUsage, Frustum, Matrix4, Sphere, Vector3 } from 'three'

// 整条街原本是一个网格。按三角形重心分格，但包围盒使用完整三个顶点，
// 跨格的长墙、屋脊、台阶和栏杆只存一次，走到格子边缘也不会缺面。
export function triangleCells(mesh,size) {
  const p=mesh.geometry.attributes.position
  if(mesh.isInstancedMesh||p.count<12000||mesh.name.startsWith('乌篷船'))return
  const grid=new Map(),v=p.array
  for(let k=0;k<v.length;k+=9) {
    const x=Math.floor((v[k]+v[k+3]+v[k+6])/(3*size))
    const z=Math.floor((v[k+2]+v[k+5]+v[k+8])/(3*size))
    const id=x*4096+z
    let cell=grid.get(id)
    if(!cell) {
      cell={box:new Box3(),triangles:[]}
      grid.set(id,cell)
    }
    const {min,max}=cell.box
    min.x=Math.min(min.x,v[k],v[k+3],v[k+6])
    min.y=Math.min(min.y,v[k+1],v[k+4],v[k+7])
    min.z=Math.min(min.z,v[k+2],v[k+5],v[k+8])
    max.x=Math.max(max.x,v[k],v[k+3],v[k+6])
    max.y=Math.max(max.y,v[k+1],v[k+4],v[k+7])
    max.z=Math.max(max.z,v[k+2],v[k+5],v[k+8])
    cell.triangles.push(k/3)
  }
  if(grid.size<2)return
  const order=p.count<65536?new Uint16Array(p.count):new Uint32Array(p.count)
  const cells=[]
  let end=0
  for(const {box,triangles} of grid.values()) {
    const start=end
    for(const a of triangles){order[end++]=a;order[end++]=a+1;order[end++]=a+2}
    cells.push({lo:box.min.toArray(),hi:box.max.toArray(),start,end})
  }
  return {order,cells}
}

function drawCells(mesh) {
  const {cells,order}=mesh.userData.cells
  const boxes=cells.map(c=>new Box3(new Vector3(...c.lo),new Vector3(...c.hi)))
  const showing=new Uint8Array(cells.length)
  const index=new BufferAttribute(new order.constructor(order.length),1).setUsage(DynamicDrawUsage)
  mesh.geometry.setIndex(index)
  mesh.geometry.setDrawRange(0,0)
  return fits=>{
    let changed=false
    for(let i=0;i<boxes.length;i++){
      const visible=Number(fits(boxes[i]))
      if(showing[i]!==visible){showing[i]=visible;changed=true}
    }
    if(!changed)return
    let count=0
    for(let i=0;i<cells.length;i++)if(showing[i]){
      const {start,end}=cells[i]
      index.array.set(order.subarray(start,end),count)
      count+=end-start
    }
    mesh.geometry.setDrawRange(0,count)
    index.clearUpdateRanges()
    if(count){index.addUpdateRange(0,count);index.needsUpdate=true}
  }
}

// 远处街坊使用实例，移动相机时只更新当前实例列表，保留缓存中的原始排列。
function drawInstances(mesh,city=false) {
  const geometry=mesh.geometry
  geometry.computeBoundingBox()
  const matrices=mesh.instanceMatrix,tints=mesh.instanceColor
  const matrix=new Matrix4(),size=mesh.count
  const boxes=city?null:Array.from({length:size},(_,i)=>{
    mesh.getMatrixAt(i,matrix)
    return geometry.boundingBox.clone().applyMatrix4(matrix)
  })
  // 市域内所有楼型的局部包围范围都是 ±0.51、±1、±0.51。脚影使用同一保守半径。
  // 保存每幢房屋的球心和半径，避免为全市数万实例分别创建 Box3。
  const bounds=city?new Float32Array(4*size):null
  const sphere=new Sphere()
  if(city) {
    mesh.computeBoundingSphere()
    for(let i=0;i<size;i++) {
      const j=i*16,m=matrices.array
      bounds[i*4]=m[j+12];bounds[i*4+1]=m[j+13];bounds[i*4+2]=m[j+14]
      const w=Math.hypot(m[j],m[j+1],m[j+2]),d=Math.hypot(m[j+8],m[j+9],m[j+10])
      const h=mesh.name==='脚影'?0:Math.abs(m[j+5])
      bounds[i*4+3]=Math.hypot(w*.52,d*.52,h)+.001
    }
  }
  mesh.instanceMatrix=matrices.clone().setUsage(DynamicDrawUsage)
  if(tints)mesh.instanceColor=tints.clone().setUsage(DynamicDrawUsage)
  mesh.frustumCulled=city
  const active=new Uint8Array(size)
  mesh.count=0
  return fits=>{
    let changed=false,count=0
    for(let i=0;i<size;i++) {
      if(city){
        sphere.center.fromArray(bounds,i*4)
        sphere.radius=bounds[i*4+3]
      }
      const visible=Number(fits(city?sphere:boxes[i]))
      if(active[i]!==visible){active[i]=visible;changed=true}
      if(!visible)continue
      if(changed) {
        mesh.instanceMatrix.copyAt(count,matrices,i)
        if(tints)mesh.instanceColor.copyAt(count,tints,i)
      }
      count++
    }
    if(changed) {
      mesh.count=count
      mesh.instanceMatrix.needsUpdate=true
      if(tints)mesh.instanceColor.needsUpdate=true
    }
  }
}

// 市域建筑数据本身是投影千米坐标，不经过景区的米制根节点变换。
export function watchBuildings(root) {
  const updates=new WeakMap(),frustum=new Frustum(),mat=new Matrix4()
  const fits=sphere=>frustum.intersectsSphere(sphere)
  return camera=>{
    if(!root.visible)return
    frustum.setFromProjectionMatrix(mat.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    for(const group of root.children)if(group.visible)for(const mesh of group.children) {
      if(!mesh.visible||!mesh.isInstancedMesh)continue
      if(!updates.has(mesh)){
        if(mesh.count<14)continue
        updates.set(mesh,drawInstances(mesh,true))
      }
      // 整格不可见时保留上一次的排列。下一帧重新进入画面时再筛选。
      if(fits(mesh.boundingSphere))updates.get(mesh)(fits)
    }
  }
}

export function watchGeometry(root,scenery=false) {
  const updates=[]
  for(const mesh of root.children){
    if(mesh.userData.cells)updates.push(drawCells(mesh))
    else if(scenery&&mesh.isInstancedMesh)updates.push(drawInstances(mesh))
  }
  const projection=new Matrix4(),clip=new Matrix4(),local=new Matrix4()
  const main=new Frustum(),mirrored=new Frustum()
  const flip=new Matrix4().makeScale(1,-1,1).setPosition(0,.072,0)
  const observer=new Vector3()
  return (camera,fog,reflection,radius)=>{
    if(!root.visible)return
    root.updateWorldMatrix(true,false)
    const near=camera.near,far=fog+12
    projection.copy(camera.projectionMatrix)
    projection.elements[10]=-(far+near)/(far-near)
    projection.elements[14]=-2*far*near/(far-near)
    clip.multiplyMatrices(projection,camera.matrixWorldInverse)
    main.setFromProjectionMatrix(local.multiplyMatrices(clip,root.matrixWorld))
    if(reflection)mirrored.setFromProjectionMatrix(local.multiplyMatrices(clip,flip).multiply(root.matrixWorld))
    root.worldToLocal(observer.copy(camera.position))
    // 保留身后可能投影到眼前的构件。水面使用主视锥和镜像视锥的并集。
    const fits=box=>main.intersectsBox(box)||(reflection&&mirrored.intersectsBox(box))||
      (!scenery&&box.distanceToPoint(observer)<radius)
    for(const update of updates)update(fits)
  }
}
