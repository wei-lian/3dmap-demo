import { Vector3, MathUtils } from 'three'
import { bindInput } from './input.js'
import { facing, motionVector, stopsFor, streetHere, streetStart } from './places.js'
import { walkRoute, followRoute, arrivalHeading, routeOrigin } from './walk-route.js'
import { waymarks } from './waymarks.js'
import { walkingShadow } from './shadow.js'

// 镜头和人物使用同一个脚底位置。近墙自动拉近第三人称镜头，退回空旷区域时平缓拉远。
export function createRoamer({campus,roads,ground,camera,canvas,scene,renderer,sun,look,publish,mode,street,crowd}){
  const scale=ground.scale
  const stops=stopsFor(campus,canvas.clientWidth/canvas.clientHeight<.85)
  const at=new Vector3(),chase=new Vector3()
  const shadow=walkingShadow(renderer,scene,ground,sun)
  let trip,markers,destination,lookAround=0,arrivalTime=0,goalYaw=null
  let actor,request,paused=false,destroyed=false,loading=false,failed=false,first=mode!=='third'
  let yaw=0,pitch=0,facingAngle=0,range=3.55,arm=3.55,fast=false,waving=0
  let crouched=false,jumpTime=0
  const jumpDuration=.82,jumpHeight=.92
  let gesture='',shoulder=0
  let p,eyeY,moved=0,stuck=0,elapsed=0,viewPitch=0,stop='gate'
  const input=bindInput(canvas,{
    restart:()=>teleport('gate'),wave,bow:()=>wave('Bow'),jump,toggleCrouch,switchView,turn,toggleTrip,zoom(step){range=MathUtils.clamp(range+step*.4,2.25,6.3)}
  })
  // 迟到的旧角色不可覆盖新的造型。模型加载失败时保留第一人称操作。
  async function dress(next){
    request?.abort()
    const job=new AbortController()
    request=job
    failed=false
    loading=true
    look=next
    waving=0
    actor?.dispose()
    actor=null
    report()
    try{
      const {createActor}=await import('../people/actor.js')
      if(job.signal.aborted)return
      const loaded=await createActor(next,job.signal)
      if(job.signal.aborted||destroyed){loaded.dispose();return}
      actor=loaded
      actor.root.scale.setScalar(scale)
      actor.root.visible=false
      shadow.actors.add(actor.root)
    }catch(e){
      if(!job.signal.aborted)failed=true
    }finally{
      if(!job.signal.aborted){loading=false;report()}
    }
  }
  function cancelTrip(){
    trip=destination=null
    goalYaw=null
    arrivalTime=lookAround=0
    markers?.update()
    report()
  }
  function toggleTrip(){
    if(trip?.status==='blocked')return navigate(destination)
    trip?.toggle()
    lookAround=0
    if(trip?.status==='walking')waving=0
    report()
  }
  function navigate(goals,origin){
    if(!campus.wings)return false
    const from=origin==null?p:routeOrigin(campus,ground,origin)
    const route=from&&walkRoute(campus,ground,from,goals)
    // 规划失败留在原位，保留清晰的失败状态，不穿过阻挡也不自动传送。
    if(!route){
      trip=null
      destination=goals
      goalYaw=null
      markers?.update()
      report()
      return false
    }
    input.clear()
    if(origin!=null){p=from;eyeY=p.y;moved=0}
    destination=goals
    trip=followRoute(route,ground)
    markers??=waymarks(scene,ground)
    goalYaw=arrivalHeading(campus,route.target)
    waving=lookAround=stuck=arrivalTime=pitch=0
    if(trip.status==='arrived')stop=route.target
    if(origin!=null&&trip.status==='walking'){
      yaw=facing([p.x,p.z],trip.sample(1.6))
      facingAngle=Math.PI-yaw
    }
    report()
    return true
  }
  function teleport(id){
    const [key,,point,target]=stops.find(s=>s[0]===id)||stops[0]
    const next=ground.stand(...point)
    if(!next)return false
    cancelTrip()
    input.clear()
    p=next
    eyeY=p.y
    yaw=facing(point,target)
    facingAngle=Math.PI-yaw
    pitch=0
    viewPitch=first?.032:-.103
    arm=range
    shoulder=0
    moved=stuck=waving=jumpTime=0
    crouched=false
    stop=key
    report()
    return true
  }
  function switchView(){
    first=!first
    pitch=0
    waving=0
    report()
  }
  function turn(x,y){
    lookAround=2.4
    yaw=(yaw+x)%(Math.PI*2)
    pitch=MathUtils.clamp(pitch+y,first?-1.3:-.91,first?1.27:.98)
  }
  function wave(name='Wave'){
    if(!actor||failed)return
    if(trip?.status==='walking')toggleTrip()
    first=false
    yaw=Math.PI-facingAngle+Math.PI
    pitch=0
    gesture=look.id==='luyou'?'Wave':name
    actor.action(name,true)
    waving=actor.gestureTime(name)
    report()
  }
  function jump(){
    if(!actor||failed||loading||jumpTime>0||crouched||trip?.status==='walking')return false
    jumpTime=jumpDuration
    waving=0
    report()
    return true
  }
  function toggleCrouch(){
    if(!actor||failed||loading||jumpTime>0)return false
    crouched=!crouched
    waving=0
    report()
    return crouched
  }
  function report(){
    if(!p||destroyed)return
    const heading=(Math.round(MathUtils.radToDeg(yaw))%360+360)%360
    publish({...streetHere(campus,roads,p,scale),first,loading,failed,fast,heading,stop,
      trip:trip?.info()||(destination?{status:'blocked',name:'未找到可通行路线',line:[]}:null),
      x:p.x,z:p.z,eye:actor?.eye,feet:p.y,meters:Math.floor(moved),blocked:stuck>.23,
      motion:jumpTime>0?'jump':crouched?'crouch':fast?'run':'walk',jumping:jumpTime>0,crouched,
      waving:waving>0&&gesture==='Wave',bowing:waving>0&&gesture==='Bow'})
    elapsed=0
  }
  function update(dt,motion,day,weather){
    const controls=input.read()
    if(controls.frozen)dt=0
    if(destination&&(controls.forward||controls.right))cancelTrip()
    if(controls.rotate)turn(controls.rotate*dt*1.7,0)
    const [dx,dz]=motionVector(yaw,controls.forward,controls.right)
    const run=!crouched&&(controls.fast||fast)
    const baseSpeed=look.id==='luyou'?(run?.89:.57):look.id==='whale'?(run?1.49:.87):look.id==='whale-student'?(run?2.32:1.32):run?2.68:1.52
    const speed=baseSpeed*(crouched?.52:1)
    const step=dt*speed*scale
    const auto=trip?.status==='walking'
    jumpTime=Math.max(0,jumpTime-dt)
    let next=auto?trip.advance(p,loading?0:step):ground.advance(p,dx*step,dz*step)
    if(!auto&&crowd?.resolvePosition){
      const safe=crowd.resolvePosition(next,scale*.31)
      const stand=ground.stand(safe.x,safe.z)
      if(stand)next=stand
    }
    const jumpProgress=jumpTime?1-jumpTime/jumpDuration:1
    const jumpLift=jumpTime?Math.sin(Math.PI*jumpProgress)*jumpHeight*scale:0
    lookAround=Math.max(0,lookAround-dt)
    if(auto&&trip.status==='arrived'){
      stop=trip.info().id
      arrivalTime=0
    }
    if(trip?.status==='arrived')arrivalTime+=dt
    if(trip&&arrivalTime>6)cancelTrip()
    // 镜头先看前方 2 米，取最短角跨过正北。允许拖动环顾，松开后平滑回正。
    if(trip&&!lookAround&&!waving){
      const walking=trip.status==='walking'
      const target=walking?facing([next.x,next.z],trip.sample(first?1.8:2.6)):
        trip.status==='arrived'?goalYaw:null
      if(target!=null){
        const angle=target-yaw
        const delta=Math.atan2(Math.sin(angle),Math.cos(angle))
        yaw+=MathUtils.clamp(delta*(1-Math.exp(-dt*(walking?5:3))),-2.65*dt,2.65*dt)
        // 到达时第三人称视点抬高，给前方的门牌留下视线。第一人称略微仰视。
        const arrivalPitch=first?.085:look.id==='whale'?-.165:-.107
        pitch=MathUtils.damp(pitch,walking?(first?-.075:-.052):arrivalPitch,3.5,dt)
      }
    }
    markers?.update(trip)
    const a=next.x-p.x,b=next.z-p.z
    const distance=Math.hypot(a,b)/scale
    moved+=distance
    stuck=distance<.0001&&Math.hypot(dx,dz)>.1?stuck+dt:0
    p=next
    if(distance>.00001){
      const diff=Math.atan2(a,b)-facingAngle
      facingAngle+=Math.atan2(Math.sin(diff),Math.cos(diff))*(1-Math.exp(-dt*18))
      waving=0
    }
    if(trip?.status==='arrived'&&goalYaw!=null&&!waving){
      const turn=Math.PI-goalYaw-facingAngle
      facingAngle+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-dt*4))
    }
    if(actor){
      actor.daylight(day)
      const pose=jumpTime?'jump':crouched?'crouch':'neutral'
      actor.pose(pose,jumpTime?Math.sin(Math.PI*jumpProgress):crouched?1:0)
      actor.root.scale.set(scale,scale*(crouched?.82:1),scale)
      actor.root.position.set(p.x,p.y+.002*scale+jumpLift,p.z)
      actor.root.rotation.y=facingAngle
      if(waving>0){
        actor.tick(dt)
        waving=Math.max(0,waving-Math.min(dt,.1))
      }else actor.walk(dt,distance,motion,run)
    }
    eyeY=MathUtils.damp(eyeY,p.y,17,dt)
    const follow=!first&&!!actor
    const eye=(actor?.eye||(look.id==='luyou'?1.174:look.id==='whale'?.84:look.id==='whale-student'?1.32:1.62))-(crouched?.42:0)
    // 导航时略从肩后俯看，避免宽帽和背包挡住路面箭头。临近目标再回到中央。
    const guiding=follow&&trip&&!waving&&['walking','paused'].includes(trip.status)
    const narrow=canvas.clientWidth/canvas.clientHeight<.8
    shoulder=MathUtils.damp(shoulder,guiding?1:0,6,dt)
    viewPitch=MathUtils.damp(viewPitch,pitch+(follow?-.103-.17*shoulder:.032),28,dt)
    at.set(p.x,eyeY+eye*scale,p.z)
    let visible=follow
    if(follow){
      const ratio=Math.max(.82,eye/1.62)
      at.y-=.53*scale*ratio
      const length=range*scale*ratio,d=Math.cos(viewPitch)*length
      const shift=shoulder*length*(narrow?.074:.245)
      chase.set(-Math.sin(yaw)*d+Math.cos(yaw)*shift,-Math.sin(viewPitch)*length,
        Math.cos(yaw)*d+Math.sin(yaw)*shift)
      const max=ground.cameraLimit(at,chase)*range
      arm=Math.min(max,MathUtils.damp(arm,max,9,dt))
      visible=arm>.75
      if(visible)at.addScaledVector(chase,arm/range)
      else at.y=eyeY+eye*scale
    }
    if(actor)actor.root.visible=visible
    shadow.draw(p,visible,day,weather)
    camera.position.copy(at)
    camera.rotation.set(viewPitch,-yaw,0,'YXZ')
    camera.updateMatrixWorld()
    elapsed+=dt
    if(elapsed>=.05)report()
  }
  function dispose(){
    destroyed=true
    input.dispose()
    request?.abort()
    actor?.dispose()
    markers?.dispose()
    shadow.dispose()
  }
  const arrival=streetStart(roads.find(r=>r.name===street),ground)
  if(Array.isArray(arrival))stops.push(arrival)
  if(!teleport(Array.isArray(arrival)?arrival[0]:arrival||'gate')){
    dispose()
    throw Error('漫游起点不在可行走区域')
  }
  dress(look)
  return {update,switchView,teleport,dress,wave,jump,toggleCrouch,dispose,navigate,toggleTrip,cancelTrip,
    getPosition(){return p},
    showCharacter(){first=false;pitch=0;report()},
    north(){yaw=0;pitch=0;lookAround=3;report()},
    fast(){fast=!fast;report()},stick:input.stick,
    pause(enabled){paused=enabled;input.pause(enabled)},get paused(){return paused}}
}
