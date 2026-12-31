import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { weatherLight } from './weather.js'
import { finishes } from './finishes.js'
import { planSize } from './local-sites.js'
import { siteActivity } from './site-activity.js'

// All locations share a single WebGL context. Release each site on departure.
export function release(root) {
  root?.userData.activity?.dispose()
  if (root?.userData) delete root.userData.activity
  const resources=new Set()
  root?.traverse(o=>{
    if(o.isInstancedMesh)resources.add(o)
    if(o.geometry)resources.add(o.geometry)
    for(const m of [o.material].flat()) if(m){resources.add(m);if(m.map)resources.add(m.map)}
  })
  for (const item of resources)item.dispose()
  root?.removeFromParent()
}

const directions={luxun:[.34,1.28,1],bazi:[.63,1.05,1.25],anchang:[.58,.75,1],keqiao:[.92,.95,1]}

// Project all eight corners for framing in portrait, landscape and the inset desktop viewport.
export function fit(camera,root,id,aspect){
  const b=new T.Box3().setFromObject(root),target=b.getCenter(new T.Vector3())
  const dir=new T.Vector3(...(directions[id]||[.56,.93,1])).normalize()
  const right=new T.Vector3().crossVectors(camera.up,dir).normalize()
  const up=new T.Vector3().crossVectors(dir,right)
  let distance=0
  for (const x of [b.min.x,b.max.x])for (const y of [b.min.y,b.max.y])for (const z of [b.min.z,b.max.z]){
    const p=new T.Vector3(x,y,z).sub(target)
    const span=Math.max(Math.abs(p.dot(right))/aspect,Math.abs(p.dot(up)))
    distance=Math.max(distance,p.dot(dir)+span/Math.tan(camera.fov*Math.PI/360)*1.06)
  }
  return {target:target.toArray(),distance,dir:dir.toArray()}
}

export function viewer(host,onChange=()=>{}){
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'})
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6))
  renderer.shadowMap.type=T.PCFShadowMap
  renderer.shadowMap.autoUpdate=false
  const canvas=renderer.domElement
  host.append(canvas)
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(36,1,.08,2200)
  camera.position.set(0,180,125)
  const controls=new OrbitControls(camera,canvas)
  controls.maxPolarAngle=1.49
  controls.minPolarAngle=.005
  controls.screenSpacePanning=false
  controls.zoomSpeed=1.5
  controls.rotateSpeed=.65
  controls.zoomToCursor=true
  const sun=new T.DirectionalLight(0xffefd5,2.05)
  const sky=new T.HemisphereLight(0xfffaf1,0xbdd3de,1.78)
  sun.position.set(-95,156,91)
  sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.normalBias=.045
  sun.shadow.bias=-.00016
  sun.shadow.radius=2
  scene.add(sky,sun,sun.target)
  const climate=weatherLight(scene,sun,sky,canvas)
  let art,background,walking=false,saved,orbit=false,last=0
  let current,id,frame,anim,disposed=false,bounds,view,aspect,mode='city',offset=0,bottom=0,lastActivityShadow=0
  // 远处逐步抬高视线。切换机位也必须先按目标距离更新限制，避免沿用上一次缩放的俯角。
  function streetAngle(distance){
    return 1.515-.49*T.MathUtils.smoothstep(distance,120,520)-.36*T.MathUtils.smoothstep(distance,520,1400)
  }
  // Demand rendering avoids consuming GPU resources while the map is still.
  function render(){
    frame=0
    if(disposed)return
    const t=performance.now()
    const rotating=orbit&&climate.state.playing&&!walking
    if(rotating) {
      const v=camera.position.clone().sub(controls.target)
      v.applyAxisAngle(camera.up,Math.min(65,t-last)*.00018)
      camera.position.copy(v.add(controls.target))
      controls.update()
    }
    last=t
    const distance=controls.getDistance()
    if(!walking&&id==='street'){
      const limit=streetAngle(distance)
      controls.maxPolarAngle=limit
      if(controls.getPolarAngle()>limit)controls.update()
    }
    if(!walking)camera.near=mode==='city'?Math.max(.004,distance*.006):Math.max(.06,distance*(id==='street'?.006:.0022))
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    if(!walking)onChange(camera,controls,mode,renderer)
    art?.update(camera,climate.state.day,climate.state.weather,walking||distance<95,t/1000)
    const activity=current?.userData.activity
    const nearby=!!activity&&(walking||distance<240)
    if(nearby){
      activity.update(t/1000,!climate.state.playing)
      // The site uses a cached shadow map. Refresh moving actors' shadows at a
      // lower rate than the view to keep their feet and vehicles grounded.
      if(climate.state.playing&&t-lastActivityShadow>=85){
        renderer.shadowMap.needsUpdate=true
        lastActivityShadow=t
      }
    }
    if(walking&&Math.hypot(camera.position.x-sun.target.position.x,camera.position.z-sun.target.position.z)>16)
      shadows(48,camera.position)
    const rain=climate.update(camera,mode==='city',walking,distance)
    renderer.render(scene,camera)
    if(rotating||rain||(nearby&&climate.state.playing))invalidate()
  }
  function invalidate(){if(!disposed&&!frame)frame=requestAnimationFrame(render)}
  function cancel(){cancelAnimationFrame(anim)}
  function position(target,pos){
    controls.target.copy(target)
    camera.position.copy(pos)
    if(id==='street')controls.maxPolarAngle=streetAngle(controls.getDistance())
    controls.update()
    invalidate()
  }
  function move({target,distance,dir=[.48,.48,1]},smooth=true){
    cancel()
    const start=controls.target.clone(),from=camera.position.clone().sub(start)
    const end=new T.Vector3(...target),dst=new T.Vector3(...dir).normalize()
    const r=from.length(),t0=performance.now()
    from.normalize()
    const q=new T.Quaternion().setFromUnitVectors(from,dst)
    function step(t){
      const f=Math.min(1,(t-t0)/630),a=f*f*(3-2*f)
      const point=start.clone().lerp(end,a)
      const vec=from.clone().applyQuaternion(new T.Quaternion().slerp(q,a))
      position(point,vec.multiplyScalar(r*(distance/r)**a).add(point))
      if(f<1)anim=requestAnimationFrame(step)
    }
    if(!smooth||!climate.state.playing||matchMedia('(prefers-reduced-motion: reduce)').matches)position(end,dst.multiplyScalar(distance).add(end))
    else anim=requestAnimationFrame(step)
  }
  function home(smooth=true){
    if(!current)return
    const factor=host.clientHeight/(host.clientHeight-bottom)
    view=mode==='site'?fit(camera,current,id,aspect):{
      target:[-2.2,0,12.8],dir:[0,1,.69],distance:Math.max(178,(host.clientWidth<760?237:254)/aspect)
    }
    move({...view,distance:view.distance*factor},smooth)
  }
  function resize(inset=offset,foot=bottom){
    offset=inset;bottom=foot
    const w=host.clientWidth||1,h=host.clientHeight||1
    aspect=Math.max(.25,(w-offset)/(h-bottom))
    renderer.setSize(w,h)
    // 短横屏的上下两排工具高度接近，取景中心留在中间可见的地图上。
    const top=Math.min(98,Math.max(0,535-h))
    camera.setViewOffset(w,h,walking?0:-offset/2,walking?0:(bottom-top)/2,w,h)
    invalidate()
  }
  function shadows(range,center=new T.Vector3()){
    sun.shadow.normalBias=Math.max(.014,range*.00057)
    sun.shadow.bias=range<60?-.000055:-.00019
    sun.target.position.copy(center)
    sun.position.set(.65,1.17,.74).multiplyScalar(range*2).add(center)
    Object.assign(sun.shadow.camera,{left:-range,right:range,top:range,bottom:-range,near:.2,far:range*6})
    sun.shadow.camera.updateProjectionMatrix()
    renderer.shadowMap.needsUpdate=true
  }
  function disposeArt(){
    if(art){art.dispose();release(art.group);release(art.dome);art=null}
    release(background);background=null
  }
  function environment(settings){
    if(settings.playing===false)cancel()
    Object.assign(climate.state,settings)
    climate.apply(current,mode==='city')
    invalidate()
  }
  function show(root,siteId,around,stops=[]){
    cancel()
    disposeArt()
    if(current)scene.remove(current)
    current=root;id=siteId
    mode=id?'site':'city'
    scene.add(root)
    camera.fov=36
    camera.far=id==='street'?4900:2350
    renderer.shadowMap.enabled=!!id
    controls.minDistance=id?1.5:.235
    controls.maxDistance=id==='street'?2150:id?1600:900
    controls.maxPolarAngle=id?1.54:1.27
    controls.zoomToCursor=!id
    camera.near=id ? .08 : .009
    camera.updateProjectionMatrix()
    if(id){
      const size=new T.Box3().setFromObject(root).getSize(new T.Vector3())
      bounds=id==='street'?306:Math.max(size.x,size.z)*.7
      art=finishes(root,id,planSize(id),invalidate,renderer,around)
      scene.add(art.group,art.dome)
      try {
        const activity=siteActivity(root,stops)
        if(activity){root.userData.activity=activity;root.add(activity.root)}
      } catch(error){console.warn('景区访客暂不可用',error)}
      background=around
      if(background)scene.add(background)
      shadows(bounds)
    }else{
      sun.target.position.set(0,0,0)
      sun.position.set(-95,156,91)
    }
    environment({})
    home(false)
  }
  function walk(enabled){
    if(enabled===walking)return
    cancel()
    walking=enabled
    controls.enabled=!walking
    if(walking){
      saved={target:controls.target.clone(),pos:camera.position.clone()}
      camera.near=.065
      shadows(48)
    }else{
      camera.fov=36
      position(saved.target,saved.pos)
      shadows(bounds)
    }
    resize()
  }
  function pan(enabled){
    controls.mouseButtons.LEFT=enabled?T.MOUSE.PAN:T.MOUSE.ROTATE
    controls.mouseButtons.RIGHT=enabled?T.MOUSE.ROTATE:T.MOUSE.PAN
    controls.touches.ONE=enabled?T.TOUCH.PAN:T.TOUCH.ROTATE
  }
  function spin(active){cancel();orbit=active;invalidate()}
  function zoom(ratio){
    cancel()
    const v=camera.position.clone().sub(controls.target)
    position(controls.target,v.multiplyScalar(ratio).add(controls.target))
  }
  function north(){
    const v=camera.position.clone().sub(controls.target)
    move({target:controls.target.toArray(),distance:v.length(),dir:[0,v.y,Math.hypot(v.x,v.z)]})
  }
  function changed(){
    const t=controls.target
    const x=T.MathUtils.clamp(t.x,mode==='site'?-bounds:-71,mode==='site'?bounds:63)
    const z=T.MathUtils.clamp(t.z,mode==='site'?-bounds:-56,mode==='site'?bounds:65)
    camera.position.x+=x-t.x;camera.position.z+=z-t.z
    t.x=x;t.z=z
    if(mode==='city'&&current?.userData.heightAt){
      const weight=1-T.MathUtils.smoothstep(controls.getDistance(),4,28)
      const y=current.userData.heightAt(x,z)*weight
      camera.position.y+=y-t.y
      t.y=y
    }
    invalidate()
  }
  controls.addEventListener('start',cancel)
  controls.addEventListener('change',changed)
  resize()
  return {renderer,camera,controls,resize,show,move,home,zoom,north,invalidate,render,
    scene,walk,pan,spin,environment,settings:climate.state,
    destroy(){
      disposed=true
      cancel();cancelAnimationFrame(frame)
      disposeArt();climate.dispose()
      controls.dispose();sun.shadow.dispose()
      renderer.dispose();canvas.remove()
    }}
}
