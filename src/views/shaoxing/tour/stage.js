import * as T from 'three'
import { loadGeography } from '../terrain.js'
import { cityMap } from './city-map.js'
import { markerLayer } from './markers.js'
import { localWorld } from './local-world.js'
import { siteCache } from './site-cache.js'
import { poseAt } from './itinerary.js'
import { cameraInput, blendPose } from './navigation.js'

const worldKey=n=>n.frame==='street'?'luxun':n.frame
const empty=[]
const copyPose=({position,target,fov})=>({position:position.clone(),target:target.clone(),fov})

export async function createStage(host,pins,config,events,signal) {
  const geo=await loadGeography(signal)
  const [homes,blocks,cover]=await Promise.all([geo.load('buildings.json'),geo.load('blocks.bin'),geo.load('cover.bin')])
  signal.throwIfAborted()
  const assets={...config,geo,homes,blocks,cover}
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'})
  const camera=new T.PerspectiveCamera(38,1,.07,2400)
  renderer.shadowMap.type=T.PCFShadowMap
  renderer.shadowMap.autoUpdate=false
  renderer.localClippingEnabled=true
  const canvas=renderer.domElement
  canvas.setAttribute('aria-label','三维展示区，拖动观察，滚轮缩放')
  host.append(canvas)
  const curtain=document.createElement('canvas')
  curtain.className='tour-curtain'
  host.append(curtain)
  const city=cityMap(geo,config.city,homes,blocks,config.tour,config.script,events.refresh)
  assets.getWorld=siteCache(assets,signal,config.first,city)
  const markers=markerLayer(pins,config.city,events.select)
  let local,building,pending,pose,current,world,manual,travel,saved,fade,ratio=1
  let warmId=0,warmup
  let lost=false,lastFrame,slowFrames=0,baseRatio=1,playingRatio=1
  const isCity=()=>world===city
  const isEye=()=>!isCity()&&(manual||pose)?.position.y<10
  const walkable=()=>current && !isCity() && isEye() &&
    (current.node.cameraType==='walk'||manual?.walking)
  function resize(){
    const w=host.clientWidth||1,h=host.clientHeight||1
    baseRatio=Math.min(1.5,window.devicePixelRatio||1,Math.sqrt(2930000/(w*h)))
    playingRatio=Math.min(baseRatio,Math.sqrt(1530000/(w*h)))
    ratio=baseRatio
    renderer.setPixelRatio(ratio)
    renderer.setSize(w,h)
    camera.aspect=w/h;camera.updateProjectionMatrix()
    events.refresh()
  }
  function contextLost(e) {
    e.preventDefault()
    lost=true
    events.error(new Error('图形设备暂时不可用，请重试或关闭未使用的三维页面'))
  }
  canvas.addEventListener('webglcontextlost',contextLost)
  const observer=new ResizeObserver(resize)
  observer.observe(host)
  resize()
  function takeOver(){
    if(!pose||!world||!current)return
    if(!manual||travel){
      manual=copyPose(pose)
      travel=null
      events.takeOver()
    }
    return manual
  }
  const input=cameraInput(canvas,{
    manual:takeOver, isEye, isCity, walkable, refresh:events.refresh,
    pick(mouse) {
      const item=world?.pick(mouse,camera)
      if(!item)return
      if(item.layer==='building') {
        const frame=document.createElement('canvas')
        frame.width=568;frame.height=320
        const h=Math.min(canvas.height,canvas.width*9/16)
        const w=h*16/9
        renderer.render(world.scene,camera)
        frame.getContext('2d').drawImage(canvas,(canvas.width-w)/2,(canvas.height-h)/2,w,h,0,0,568,320)
        item.photo=frame.toDataURL('image/webp',.85)
      }
      events.select(item)
    }
  })
  function ready(node){
    return node.frame==='city'||local?.id===worldKey(node)
  }
  // 常驻一个城市和一个近景。快速跳章时仅最后一次异步请求可接管当前场景。
  async function prepare(node) {
    if(ready(node))return
    const id=worldKey(node)
    if(building===id)return pending
    building=id
    const work=localWorld(id,assets,renderer,events.refresh,signal)
    pending=work
    try {
      const next=await work
      if(signal.aborted||work!==pending){next.dispose();return}
      if(local===world&&world)freeze()
      local?.dispose()
      local=next
    } finally {
      if(pending===work)building=pending=null
    }
  }
  // 市域开场时先把下一处的碰撞网格、材质和几何准备好。用户跳转时仍以当前选择为准。
  function warmStreet() {
    if(warmId||building||local)return
    const index=config.tour.find(current.node.id)?.index??-1
    const next=config.tour.nodes.slice(index+1).find(n=>n.frame!=='city')
    if(!next)return
    warmId=requestAnimationFrame(async()=>{
      try {
        if(signal.aborted||building||local||!isCity())return
        await prepare(next)
        if(signal.aborted||!isCity()||local?.id!==worldKey(next))return
        const enabled=renderer.shadowMap.enabled
        try {
          renderer.shadowMap.enabled=true
          renderer.compile(local.scene,camera)
        }finally{renderer.shadowMap.enabled=enabled}
        warmup={site:local,node:next}
        events.refresh()
      }catch{
        // 首次主动进入该镜头时仍会由正常加载流程处理错误。
      }
    })
  }
  function uploadStreet() {
    const {site,node}=warmup
    warmup=null
    if(site!==local||!isCity())return
    const state=config.tour.locate(node.start)
    const view=poseAt(state,site.profiles.get(node.id))
    site.transform(view,node.frame)
    const eye=new T.PerspectiveCamera(view.fov,camera.aspect,.09,2450)
    eye.position.copy(view.position)
    eye.lookAt(view.target)
    eye.updateMatrixWorld()
    // 与下一帧共用着色器和显存，但本次只上传，不覆盖画面。紧接着正常绘制市域。
    const enabled=renderer.shadowMap.enabled
    try {
      renderer.shadowMap.enabled=true
      site.update(eye,state,false)
      renderer.setScissorTest(true)
      renderer.setScissor(0,0,0,0)
      renderer.render(site.scene,eye)
    }finally{
      renderer.setScissorTest(false)
      renderer.shadowMap.enabled=enabled
    }
  }
  function freeze(){
    if(!world||!pose||saved||lost||signal.aborted)return
    fade?.cancel()
    // 仅转场时保留上一帧。正常行车不读回显存。
    renderer.render(world.scene,camera)
    curtain.width=canvas.width;curtain.height=canvas.height
    curtain.getContext('2d').drawImage(canvas,0,0)
    curtain.style.opacity='1'
    saved=true
  }
  function dissolve(motion) {
    if(!saved)return
    saved=false
    curtain.style.opacity='0'
    const clear=()=>{curtain.width=curtain.height=1}
    if (!motion) {clear();return}
    fade=curtain.animate([{opacity:1},{opacity:0}],{duration:630,easing:'ease-in-out'})
    fade.onfinish=clear
  }
  function reset(blend=false) {
    if(manual&&blend&&pose&&!isCity()) {freeze();travel=null}
    else if(manual&&blend&&pose)travel={start:copyPose(pose),time:0,duration:.66}
    else travel=null
    manual=null
    input.reset()
  }
  function focus(item,animate=true) {
    const spot=world?.features?.find(f=>f.id===item.id)
    let end
    if (spot && item.layer==='feature') {
      end={position:local.toWorld(spot.position),target:local.toWorld(spot.target),fov:57,walking:true}
    }else if(item.point){
      const target=item.point.clone()
      const district=item.layer==='district'
      if(district) {
        const bounds=geo.data.districts[item.name]?.flat()
        if(bounds) {
          const arr=Array.from({length:bounds.length/2},(_,i)=>new T.Vector2(bounds[2*i]/1000,bounds[2*i+1]/1000))
          const center=new T.Box2().setFromPoints(arr).getCenter(new T.Vector2())
          target.set(center.x,geo.height(center.x,center.y),center.y)
        }
      }
      const distance=isCity()?(district?72:item.layer==='building'?.36:3.1):Math.min(15,pose.position.distanceTo(target)*.91)
      const dir=pose.position.clone().sub(target)
      if(isCity())dir.set(.13,.98,.87)
      dir.y=Math.max(dir.y,dir.length()*.32)
      end={target,position:target.clone().add(dir.setLength(distance)),fov:isCity()?41:56}
    }
    if(!end)return
    input.reset()
    if(animate&&isCity())travel={start:copyPose(pose),time:0,duration:1.16}
    else {travel=null;if(animate)freeze()}
    manual=end
    events.refresh()
  }
  function adapt(now,active) {
    const ms=now-lastFrame
    if(active&&ms>39&&ms<220)slowFrames++
    else if(!active||ms<=32)slowFrames=Math.max(0,slowFrames-1)
    const floor=Math.min(.68,Math.sqrt(890000/(host.clientWidth*host.clientHeight)))
    if(slowFrames>11&&playingRatio>floor){
      playingRatio=Math.max(floor,playingRatio*.87)
      slowFrames=0
    }
    // 停下查看细节时恢复清晰度，只调节三维画布，字幕与数据始终按原生尺寸绘制。
    const goal=active?playingRatio:baseRatio
    if(Math.abs(goal-ratio)>.005){ratio=goal;renderer.setPixelRatio(ratio)}
    lastFrame=now
  }
  function frameAtlas(distance,compact) {
    const w=host.clientWidth,h=host.clientHeight
    const sides=!compact&&w>1010&&h>=590
    const margin=sides?T.MathUtils.clamp(.2*w,230,395)+T.MathUtils.clamp(.0185*w,15,52):0
    const space=w-2*margin-(sides?64:0)
    const scale=sides?Math.max(1,.87*h/Math.max(1,space)):1
    const far=T.MathUtils.smoothstep(distance,80,168)
    camera.zoom=1/(1+far*(scale-1))
    if(sides)camera.setViewOffset(w,h,far*20,far*5,w,h)
    else if(camera.view?.enabled)camera.clearViewOffset()
  }
  function render(state,options,dt=0) {
    if(lost||signal.aborted||!ready(state.node))return
    const {node}=state
    const newWorld=node.frame==='city'?city:local
    const changed=node.id!==current?.node.id
    if(changed){
      if (world && (newWorld!==world || node.transition==='crossfade'||Math.abs(current.node.index-node.index)>1) && options.motion)freeze()
      reset()
      renderer.shadowMap.needsUpdate=true
    }
    world=newWorld;current=state
    const cityView=isCity()
    if(warmup)uploadStreet()
    renderer.shadowMap.enabled=!cityView
    if(manual) {
      input.step(manual,world,dt)
      pose=manual
    }else{
      pose=poseAt(state,local?.profiles.get(node.id))
      if(!cityView)world.transform(pose,node.frame)
      if(cityView) {
        const factor=Math.max(1,1.07/camera.aspect)
        pose.position.sub(pose.target).multiplyScalar(factor).add(pose.target)
      }
    }
    if(travel){
      travel.time+=dt
      const t=options.motion?Math.min(1,travel.time/travel.duration):1
      if(t<1)pose=blendPose(travel.start,pose,t*t*(3-2*t))
      else travel=null
    }
    adapt(performance.now(),options.running||!!travel||input.moving)
    const d=pose.position.distanceTo(pose.target)
    camera.near=cityView?Math.max(.001,d*.004):.09
    camera.far=cityView?680:2450
    camera.fov=pose.fov
    if(cityView)frameAtlas(d,options.compact)
    else {
      camera.zoom=1
      if(camera.view?.enabled)camera.clearViewOffset()
    }
    camera.position.copy(pose.position)
    camera.lookAt(pose.target)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    if(cityView) {
      const growth=options.motion&&options.running?T.MathUtils.smootherstep(state.elapsed,0,1.3):1
      city.update({...pose,aspect:camera.aspect},options.time,options.layers,options.area,
        options.highlight||node.highlight,node.id,camera,options.report,growth)
    } else local.update(camera,state,!!manual)
    renderer.render(world.scene,camera)
    if(cityView)warmStreet()
    const items=cityView?city.items:node.frame==='street'?empty:local.features
    markers.update(camera,items,{...options,distance:d,manual:!!manual,highlight:options.highlight||node.highlight})
    dissolve(options.motion)
    const facing=pose.target.clone().sub(pose.position)
    const stats=manual&&node.route?node.route.at(state.elapsed):pose
    return {speed:stats.speed||0,meters:stats.meters||0,remaining:stats.remaining,turn:stats.turn,
      roadIndex:stats.roadIndex||0,heading:stats.heading??Math.atan2(facing.x,-facing.z),fov:pose.fov,
      eye:pose.position.toArray(),walking:!!walkable(),city:cityView,ratio,inset:node.route?world.inset:null}
  }
  function destroy() {
    cancelAnimationFrame(warmId)
    input.destroy();markers.clear();observer.disconnect()
    canvas.removeEventListener('webglcontextlost',contextLost)
    fade?.cancel();city.dispose();local?.dispose()
    renderer.dispose();canvas.remove();curtain.remove()
  }
  return {render,ready,prepare,focus,freeze,reset,destroy,zoom:input.zoom,
    cancelPreparation(){building=pending=null},
    find:id=>city.items.find(i=>i.id===id||i.name===id),
    get moving(){return !!travel||input.moving}}
}
