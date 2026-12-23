import { AnimationMixer,Group,MathUtils,SRGBColorSpace } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { fetchKit } from './sources.js'
import { dressKit,wears } from './costume.js'
import { normalizeLook } from './roster.js'

// 释放当前实例独占的 GPU 资源，避免反复选角后纹理和骨骼纹理常驻。
function release(root){
  const resources=new Set()
  root.traverse(n=>{
    if(!n.isMesh)return
    resources.add(n.geometry)
    resources.add(n.material)
    if(n.material.map)resources.add(n.material.map)
    if(n.skeleton)resources.add(n.skeleton)
  })
  for(const item of resources){
    item.dispose()
    item.source?.data?.close?.()
  }
}

// 角色工坊允许即刻切换全部配件；地图只解析玩家选中的一套装束。
export async function createActor(options,signal,wardrobe=false){
  const look=normalizeLook(options)
  const source=await fetchKit(look.id,signal)
  signal.throwIfAborted()
  const data=wardrobe?source:dressKit(source,look).buffer
  const {scene,animations,parser}=await new GLTFLoader().parseAsync(data,'')
  const root=new Group()
  root.name='Campus_'+look.id
  root.add(scene)
  const mixer=new AnimationMixer(scene)
  let active,phase=0,disposed=false
  function dispose(){
    if(disposed)return
    disposed=true
    mixer.stopAllAction()
    mixer.uncacheRoot(scene)
    root.removeFromParent()
    release(root)
  }
  try{
    if(wardrobe&&look.id!=='whale'){
      const doc=parser.json,visible=new Set(doc.scenes[0].nodes)
      // GLB 母版默认只展示一套成衣，替换部件共享原骨架。
      const parts=doc.nodes.flatMap((node,i)=>node.mesh!=null&&!visible.has(i)?[parser.getDependency('node',i)]:[])
      for(const mesh of await Promise.all(parts))scene.add(mesh)
    }
    signal.throwIfAborted()
    const hips=scene.getObjectByName('Hips')
    const {stride,eye}=hips.userData
    const actions=Object.fromEntries(animations.map(clip=>[clip.name,mixer.clipAction(clip)]))
    const toggles=[],materials=new Set()
    scene.traverse(n=>{
      if(n.userData.uniform||n.userData.accessory){
        toggles.push(n)
        if(n.userData.uniform)n.scale.setScalar(1)
      }
      if(!n.isMesh)return
      n.frustumCulled=!n.isSkinnedMesh
      n.castShadow=false
      n.receiveShadow=!wardrobe
      if(!wardrobe&&n.material.emissive){
        materials.add(n.material)
        if(n.material.map)n.material.emissiveMap=n.material.map
      }
      if(n.material.map){
        n.material.map.colorSpace=SRGBColorSpace
        n.material.map.anisotropy=wardrobe?4:2
      }
      // 透明发卡和眉睫使用多重采样覆盖，削弱边缘锯齿。
      if(n.material.alphaTest>0)n.material.alphaToCoverage=true
    })
    // 夜景保留少量原有色彩，沿用皮肤、头发和衣物纹理，不对整座校园加灯。
    let lit=true
    function daylight(day){
      if(day===lit)return
      lit=day
      for(const m of materials)m.emissive.copy(m.color).multiplyScalar(day?0:.22)
    }
    const dress=style=>{
      for(const n of toggles)n.visible=wears(n.userData,style)
    }
    function action(name,instant=false){
      const next=actions[name]||actions.Idle
      if(active===next&&!instant)return
      if(instant)mixer.stopAllAction()
      next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play()
      if(active&&!instant)active.crossFadeTo(next,.16,false)
      active=next
      if(next===actions.Walk)active.time=phase*active.getClip().duration
      if(instant)mixer.update(0)
    }
    // 以实际移动距离推进步态。被墙体挡住时自然停下，不在原地踏步。
    function walk(dt,distance,idle=true){
      const moving=distance>1e-5
      action(moving?'Walk':'Idle')
      if(moving){
        const delta=distance/stride
        phase=(phase+delta)%1
        active.timeScale=delta*active.getClip().duration/Math.max(.0001,dt)
      }
      mixer.update(moving||idle?dt:0)
    }
    dress(look)
    action('Idle',true)
    return {root,look,eye:eye||1.05,stride,dress,action,walk,daylight,dispose,waveTime:actions.Wave?.getClip().duration||2,
      tick(dt){mixer.update(MathUtils.clamp(dt,0,.1))}}
  }catch(e){
    dispose()
    throw e
  }
}
