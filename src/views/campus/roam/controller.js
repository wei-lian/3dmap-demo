import { Vector3, MathUtils } from 'three'
import { bindInput } from './input.js'
import { facing, motionVector, stopsFor, streetHere, streetStart } from './places.js'
import { walkingShadow } from './shadow.js'

// 镜头和人物使用同一个脚底位置。近墙自动拉近第三人称镜头，退回空旷区域时平缓拉远。
export function createRoamer({campus,roads,ground,camera,canvas,scene,renderer,sun,look,publish,mode,street}){
  const scale=ground.scale
  const stops=stopsFor(campus,canvas.clientWidth/canvas.clientHeight<.85)
  const at=new Vector3(),chase=new Vector3()
  const shadow=walkingShadow(renderer,scene,ground,sun)
  let actor,request,paused=false,destroyed=false,loading=false,failed=false,first=mode!=='third'
  let yaw=0,pitch=0,facingAngle=0,range=3.55,arm=3.55,fast=false,waving=0
  let p,eyeY,moved=0,stuck=0,elapsed=0,viewPitch=0,stop='gate'
  const input=bindInput(canvas,{
    restart:()=>teleport('gate'),wave,switchView,turn,zoom(step){range=MathUtils.clamp(range+step*.4,2.25,6.3)}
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
  function teleport(id){
    const [key,,point,target]=stops.find(s=>s[0]===id)||stops[0]
    const next=ground.stand(...point)
    if(!next)return false
    input.clear()
    p=next
    eyeY=p.y
    yaw=facing(point,target)
    facingAngle=Math.PI-yaw
    pitch=0
    viewPitch=first?.032:-.103
    arm=range
    moved=stuck=waving=0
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
    yaw=(yaw+x)%(Math.PI*2)
    pitch=MathUtils.clamp(pitch+y,first?-1.3:-.91,first?1.27:.98)
  }
  function wave(){
    if(!actor||failed)return
    first=false
    yaw=Math.PI-facingAngle+Math.PI
    pitch=0
    actor.action('Wave',true)
    waving=actor.waveTime
    report()
  }
  function report(){
    if(!p||destroyed)return
    const heading=(Math.round(MathUtils.radToDeg(yaw))%360+360)%360
    publish({...streetHere(campus,roads,p,scale),first,loading,failed,fast,heading,stop,
      x:p.x,z:p.z,eye:actor?.eye,feet:p.y,meters:Math.floor(moved),blocked:stuck>.23,waving:waving>0})
    elapsed=0
  }
  function update(dt,motion,day,weather){
    const controls=input.read()
    if(controls.frozen)dt=0
    if(controls.rotate)turn(controls.rotate*dt*1.7,0)
    const [dx,dz]=motionVector(yaw,controls.forward,controls.right)
    const speed=controls.fast||fast?2.68:1.52
    const step=dt*speed*scale
    const next=ground.advance(p,dx*step,dz*step)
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
    if(actor){
      actor.daylight(day)
      actor.root.position.set(p.x,p.y+.002*scale,p.z)
      actor.root.rotation.y=facingAngle
      if(waving>0){
        actor.tick(dt)
        waving=Math.max(0,waving-Math.min(dt,.1))
      }else actor.walk(dt,distance,motion)
    }
    eyeY=MathUtils.damp(eyeY,p.y,17,dt)
    const follow=!first&&!!actor
    const eye=actor?.eye||(look.id==='whale'?1.05:1.62)
    viewPitch=MathUtils.damp(viewPitch,pitch+(follow?-.103:.032),28,dt)
    at.set(p.x,eyeY+eye*scale,p.z)
    let visible=follow
    if(follow){
      const ratio=eye/1.62
      at.y-=.53*scale*ratio
      const length=range*scale*ratio,d=Math.cos(viewPitch)*length
      chase.set(-Math.sin(yaw)*d,-Math.sin(viewPitch)*length,Math.cos(yaw)*d)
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
    shadow.dispose()
  }
  const arrival=streetStart(roads.find(r=>r.name===street),ground)
  if(Array.isArray(arrival))stops.push(arrival)
  if(!teleport(Array.isArray(arrival)?arrival[0]:arrival||'gate')){
    dispose()
    throw Error('漫游起点不在可行走区域')
  }
  dress(look)
  return {update,switchView,teleport,dress,wave,dispose,
    showCharacter(){first=false;pitch=0;report()},
    north(){yaw=0;pitch=0;report()},
    fast(){fast=!fast;report()},stick:input.stick,
    pause(enabled){paused=enabled;input.pause(enabled)},get paused(){return paused}}
}
