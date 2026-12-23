import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import kitSizes from './kit-sizes.json' with { type: 'json' }
import operations from './operations.json' with { type: 'json' }
import { treeHeight, treePlacement } from './site-plan.js'
import { campusFinishes } from './nanshan/finishes.js'

const reference = new Map(operations.profiles.map(({id})=>[id, kitSizes[id]]))
const joints = ['pelvis','torso','head', ...['L','R'].flatMap(side =>
  ['arm','forearm','thigh','shin','shoe'].map(key=>key+side))]

export const nanshanKitUrl = new URL('./assets/nanshan-site.glb', import.meta.url)
export const campusKitUrl = new URL('./assets/nanshan.glb', import.meta.url)

// 只在进入三维地图时加载。其它校区沿用八种原型，按各自地块调整宽深。
export async function loadCampusKit(signal, key) {
  const response = await fetch(key==='nanshan'?nanshanKitUrl:campusKitUrl, {signal})
  if (!response.ok) throw Error('校园模型请求失败 ' + response.status)
  const buffer = await response.arrayBuffer()
  signal.throwIfAborted()
  const kit = await parseCampusKit(buffer)
  if (signal.aborted) {
    kit.dispose()
    signal.throwIfAborted()
  }
  return kit
}

// Blender 中以顶点色记录石材、砖、衣料和绿化，网页按功能共用少量材质。
export async function parseCampusKit(bytes) {
  const {scene} = await new GLTFLoader().parseAsync(bytes, '')
  const assets = new Map(), originals = new Set(), geometries = new Set()
  for (const obj of scene.children) {
    const parts = []
    obj.traverse(node => {
      if (!node.isMesh) return
      const role = node.material.name.replace('Campus_', '')
      const geometry = node.geometry
      originals.add(node.material)
      geometries.add(geometry)
      parts.push({geometry, role})
    })
    assets.set(obj.userData.asset, parts)
  }
  for (const mat of originals) mat.dispose()
  const nanshan=assets.has('sports_center')
  const required = [
    ...Array.from(reference.keys(), id=>'shell_'+id), 'track',...(nanshan?['sports_center','academic','residential','pavilions','grounds']:['court','gate']),'courtyard','residence','shop','tower',
    'bench','lantern','bin','planter','camphor','ginkgo','cedar','grove',
    ...[0,1,2].flatMap(i => joints.map(id=>'student'+i+'_'+id))
  ]
  if (required.some(name => !assets.has(name) || !assets.get(name).length ||
    assets.get(name).some(p=>!p.geometry.attributes.color || !['stone','glass','light','accent'].includes(p.role)))) {
    for (const geometry of geometries) geometry.dispose()
    throw Error('校园模型部件或材质不完整')
  }
  const finishes=nanshan ? campusFinishes(assets) : null
  const stone = new T.MeshLambertMaterial({vertexColors:true})
  const fabric = stone.clone()
  const glass = new T.MeshLambertMaterial({vertexColors:true})
  const light = new T.MeshBasicMaterial({vertexColors:true})
  const colors = {stone, glass, light}
  const owned = new Set([stone,glass,light,fabric])
  let previousDay
  function daylight(day) {
    if (previousDay === day) return
    previousDay = day
    finishes?.daylight(day)
    fabric.color.setScalar(day ? 1 : 1.45)
    light.color.set(day ? '#849eae' : '#fff7e6')
    if(nanshan && !day) light.color.setRGB(2.75,1.86,1.05)
    glass.color.set(day ? '#f0faff' : '#a4c3db')
  }
  daylight(false)

  // 单独保留楼顶状态材质，不让状态色覆盖砖面、玻璃及窗光。
  function building(parent, b, accent) {
    const [width, depth] = reference.get(b.id)
    const wall = (finishes?.masonry ?? stone).clone()
    owned.add(wall)
    owned.add(accent)
    let top = 0
    for (const {geometry,role,finish} of assets.get('shell_'+b.id)) {
      const material = role === 'accent' ? accent : role === 'stone' ? wall : finish ?? colors[role]
      const mesh = new T.Mesh(geometry,material)
      mesh.userData.kit = true
      if (!nanshan) mesh.scale.set(b.w/width,1,b.d/depth)
      mesh.name = b.name + ' · ' + role
      mesh.castShadow = mesh.receiveShadow = role === 'stone'
      parent.add(mesh)
      if (!geometry.boundingBox) geometry.computeBoundingBox()
      top=Math.max(top,geometry.boundingBox.max.y)
    }
    return {wall,top}
  }

  // 保持每个关节的独立旋转轴。左右腿若颜色也一致则直接复用 GLB 网格。
  function jointFactory(parentIndex) {
    return (parent,x,y,z,unused,key) => {
      const name = 'student'+parentIndex+'_'+key
      const [{geometry}] = assets.get(name)
      const joint = new T.Mesh(geometry,fabric)
      joint.userData.kit = true
      joint.name = name
      joint.position.set(x,y,z)
      joint.receiveShadow = true
      parent.add(joint)
      return joint
    }
  }

  // 实例矩阵只生成一次。仅当相机改变时，才更新视锥内的实例及远近层级。
  const batches = []
  const lodHeight = {...treeHeight, lantern:18, bench:11, bin:4, planter:8}
  const view = new T.Matrix4(), previous = new T.Matrix4(), frustum = new T.Frustum()
  let previousHeight = 0, previousShadows

  function bucket(parent, name, count, shadow) {
    const meshes = assets.get(name).map(({geometry,role,finish})=>{
      const mesh = new T.InstancedMesh(geometry,finish ?? colors[role],count)
      mesh.userData.kit = true
      mesh.name = name+' · '+role
      mesh.castShadow = mesh.receiveShadow = shadow && role === 'stone'
      // 视锥和远近判断按单个物体完成，不再使用整批对象的大包围球。
      mesh.frustumCulled = false
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      parent.add(mesh)
      return mesh
    })
    return {meshes,items:[]}
  }

  function fill(group) {
    for(const mesh of group.meshes) {
      mesh.count = group.items.length
      mesh.visible = mesh.count > 0
      for(let i=0; i<mesh.count; i++) {
        const item=group.items[i]
        mesh.setMatrixAt(i,item.matrix)
        if(item.tint)mesh.setColorAt(i,item.tint)
      }
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }

  function place(parent, items, shadow=true) {
    const groups = new Map()
    for (const item of items) {
      if (!groups.has(item.name)) groups.set(item.name,[])
      groups.get(item.name).push(item)
    }
    const pose = new T.Object3D()
    for (const [name, placements] of groups) {
      const near = bucket(parent,name,placements.length,shadow)
      const far = assets.has(name+'_far') ? bucket(parent,name+'_far',placements.length,shadow) : null
      const bounds = new T.Box3()
      for (const {geometry} of assets.get(name)) {
        if(!geometry.boundingBox)geometry.computeBoundingBox()
        bounds.union(geometry.boundingBox)
      }
      const sphere = bounds.getBoundingSphere(new T.Sphere())
      const tinted = placements.some(p=>p.tint !== undefined)
      const entries = placements.map(({x,y=0,z,sx=1,sy=1,sz=1,angle=0,tint=1})=>{
        pose.position.set(x,y,z)
        pose.rotation.y = angle
        pose.scale.set(sx,sy,sz)
        pose.updateMatrix()
        return {matrix:pose.matrix.clone(), tint:tinted?new T.Color().setScalar(tint):null,
          sphere:sphere.clone().applyMatrix4(pose.matrix), size:(lodHeight[name] || 0)*sy}
      })
      near.items.push(...entries)
      fill(near)
      if(far)fill(far)
      batches.push({entries,near,far,shadow})
    }
  }

  // 两个切换阈值避免在临界距离反复跳变。阴影投射物不随屏幕边缘消失。
  function update(camera,height,refreshShadows=false) {
    view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    if(height===previousHeight && view.equals(previous) && refreshShadows===previousShadows)return
    previous.copy(view)
    previousHeight=height
    previousShadows=refreshShadows
    frustum.setFromProjectionMatrix(view)
    const focal = height*.5*camera.projectionMatrix.elements[5]
    for(const {entries,near,far,shadow} of batches){
      near.items.length=0
      if(far)far.items.length=0
      let changed=false
      for (const item of entries) {
        const visible=(shadow && refreshShadows) || frustum.intersectsSphere(item.sphere)
        if(visible!==item.visible)changed=true
        item.visible=visible
        if(!visible)continue
        if(far){
          const pixels = focal*item.size/Math.max(1,camera.position.distanceTo(item.sphere.center))
          const simple = pixels < (item.simple ? 29 : 24)
          if(simple!==item.simple)changed=true
          item.simple=simple
        }
        const batch = item.simple ? far : near
        batch.items.push(item)
      }
      if(changed){
        fill(near)
        if(far)fill(far)
      }
    }
  }
  function trees(parent,items) { place(parent, items.map(treePlacement)) }
  function dispose() {
    finishes?.dispose()
    for(const geometry of geometries) geometry.dispose()
    for(const mat of owned) mat.dispose()
  }
  return {nanshan,building,jointFactory,trees,place,daylight,update,dispose}
}
