import { Frustum, Matrix4, Sphere, InstancedMesh, DynamicDrawUsage } from 'three'
import { createPedestrian } from '../models.js'
import { humanScale } from '../nanshan/grounds.js'

// 远处只需三套动作骨架，采样后按相同关节批量绘制。实际着装和骨骼在近处独立加载。
export function distantCrowd(roads,kit,capacity){
  const view=new Frustum(),matrix=new Matrix4(),ball=new Sphere()
  const rigs=[0,1,2].map(i=>{
    const {root,walk}=createPedestrian(i,kit,humanScale)
    const parts=[]
    root.traverse(node=>{
      if(!node.isMesh)return
      const mesh=new InstancedMesh(node.geometry,node.material,capacity)
      mesh.count=0
      mesh.frustumCulled=false
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      mesh.name='远处同学 · '+(node.userData.joint||'投影')
      mesh.userData.kit=node.userData.kit
      mesh.receiveShadow=node.receiveShadow
      parts.push({mesh,node})
      roads.add(mesh)
    })
    return {root,walk,parts}
  })
  function begin(camera){
    view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    for(const {parts} of rigs)for(const {mesh} of parts)mesh.count=0
  }
  // 给人物整体留出摆臂、竹笠和跑步的余量。单个蒙皮部件不能用静止姿势的包围盒裁剪。
  function inView(position){
    ball.center.copy(position)
    ball.center.y+=.76
    ball.radius=1.36
    return view.intersectsSphere(ball)
  }
  function add(person,time,shadowOnly){
    const {root,walk,parts}=rigs[person.style]
    root.position.copy(person.root.position)
    root.rotation.y=person.root.rotation.y
    if(!shadowOnly)walk(time,person.speed,person.path)
    root.updateMatrixWorld()
    for(const {mesh,node} of parts){
      if(shadowOnly&&node!==root.children[0])continue
      mesh.setMatrixAt(mesh.count++,node.matrixWorld)
    }
  }
  function end(){
    for(const {parts} of rigs)for(const {mesh} of parts){
      mesh.visible=mesh.count>0
      if(mesh.visible)mesh.instanceMatrix.needsUpdate=true
    }
  }
  // 几何体、材质与实例缓冲区由场景统一回收。
  return {begin,inView,add,end}
}
