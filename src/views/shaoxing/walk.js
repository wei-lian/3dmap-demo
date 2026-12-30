import { MathUtils, Mesh, MeshBasicMaterial, CircleGeometry, Vector3 } from 'three'
import { bindInput } from '../campus/roam/input.js'
import { walkGround } from './walk-ground.js'

// 与南山共用鼠标、键盘及触屏事件。平面移动在模型局部坐标内求解，
// 然后把相机和小地图一起转回街道方位，进出漫游不改动轨道相机目标。
export function siteWalk(stage,model,place,stops,report,look) {
  const {camera,renderer}=stage,ground=walkGround(model)
  const point=new Vector3()
  const contact=new Mesh(new CircleGeometry(.32,24),new MeshBasicMaterial({color:0x241a14,transparent:true,opacity:.28,depthWrite:false}))
  contact.rotation.x=-Math.PI/2
  contact.visible=false
  stage.scene.add(contact)
  let index=0,p,eye,yaw,pitch,steps,stuck,clock,frame,fast=false,dirty=true,live=true
  let fov=60
  let actor,job,loading=false,failed=false,third=false,range=3.6,gesture=0,face=0
  const input=bindInput(renderer.domElement,{
    turn,restart:()=>jump(0),switchView,wave,bow:()=>wave('Bow'),toggleTrip(){},
    zoom(d){
      if(third)range=MathUtils.clamp(range+d*.35,2.1,6.2)
      else fov=MathUtils.clamp(fov+d*4,28,84)
      dirty=true
    }
  })
  // 第三人称才加载所选 GLB。切换地点或换装时取消上一份模型请求。
  async function dress(next) {
    look=next
    job?.abort()
    actor?.dispose()
    actor=null
    third=dirty=loading=true
    failed=false
    const request=job=new AbortController()
    try {
      const {createActor}=await import('../campus/people/actor.js')
      if (request.signal.aborted) return
      const loaded=await createActor(look,request.signal)
      if (!live||request.signal.aborted) {loaded.dispose();return}
      actor=loaded
      stage.scene.add(actor.root)
      face=Math.PI-yaw
    } catch {
      if (!request.signal.aborted) {third=false;failed=true}
    } finally {
      if (!request.signal.aborted) {loading=false;dirty=true}
    }
  }
  function switchView(){
    if(!third&&!actor)return dress(look)
    third=!third
    pitch=0
    dirty=true
  }
  function wave(name='Wave'){
    if(!actor||!third)return
    actor.action(name,true)
    gesture=actor.gestureTime(name)
    face=-yaw
    dirty=true
  }
  function jump(i) {
    // 竖屏退至入口广场东侧，仍在铺装面上，避免把景墙两端裁掉。
    const narrow=place.id==='luxun'&&i===0&&camera.aspect<.88
    const [,x,y,z,a,b,c]=narrow?['故里景墙',133,1.173,27.2,101,4.12,27]:stops[i]
    const next=ground.stand(x,z,y)
    if (!next) return false
    input.clear()
    index=i
    p=next
    eye=p.y
    yaw=Math.atan2(a-x,z-c)
    face=Math.PI-yaw
    pitch=Math.atan2(b-eye-1.62,Math.hypot(a-x,c-z))
    steps=stuck=0
    fov=place.id==='luxun'&&i===0&&!narrow?49:60
    draw()
    return true
  }
  function turn(dx,dy) {
    yaw=(yaw+dx)%(2*Math.PI)
    pitch=MathUtils.clamp(pitch+dy,-1.36,1.4)
    dirty=true
  }
  function draw() {
    const heading=yaw-model.rotation.y
    point.set(p.x,eye+1.62,p.z)
    contact.visible=false
    let tilt=pitch
    if(actor){
      actor.daylight(stage.settings.day)
      model.localToWorld(actor.root.position.set(p.x,p.y,p.z))
      actor.root.rotation.y=face+model.rotation.y
      actor.root.visible=false
      if(third){
        const at=eye+Math.min(1.17,actor.eye*.8)
        const angle=pitch-.134,d=range*Math.cos(angle)
        const dx=-Math.sin(yaw)*d,dy=-Math.sin(angle)*range,dz=Math.cos(yaw)*d
        const k=ground.clearance(p.x,at,p.z,dx,dy,dz)
        if(k*range>.82){
          point.set(p.x+k*dx,Math.max(p.y+.18,at+k*dy),p.z+k*dz)
          tilt=angle
          actor.root.visible=true
          contact.visible=true
          contact.position.copy(actor.root.position)
          contact.position.y+=.018
        }
      }
    }
    model.localToWorld(point)
    camera.position.copy(point)
    camera.rotation.set(tilt,-heading,0,'YXZ')
    camera.fov=Math.min(94,fov+Math.max(0,1-camera.aspect)*39)
    camera.updateProjectionMatrix()
    stage.invalidate()
    report({index,meters:Math.floor(steps),fast,blocked:stuck>.23,x:p.x,z:p.z,yaw,third,loading,failed,
      bearing:(Math.round(MathUtils.radToDeg(heading-place.yaw))%360+360)%360})
    dirty=false
  }
  function update(time) {
    if (!live) return
    frame=requestAnimationFrame(update)
    const dt=Math.min(.25,(time-(clock||time))/1000)
    clock=time
    const {forward,right,rotate,fast:shift,frozen}=input.read()
    if (frozen) return
    if (rotate) turn(rotate*dt*1.7,0)
    let moved=0
    if (forward || right) {
      const s=Math.sin(yaw),c=Math.cos(yaw)
      const step=dt*((shift||fast)?3.65:1.55)/Math.max(1,Math.hypot(forward,right))
      const next=ground.advance(p,(s*forward+c*right)*step,(-c*forward+s*right)*step)
      const d=Math.hypot(next.x-p.x,next.z-p.z)
      if(d>.00001){
        moved=d
        const delta=Math.atan2(next.x-p.x,next.z-p.z)-face
        face+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*16))
        gesture=0
      }
      if (d || stuck<=.23) dirty=true
      steps+=d
      stuck=d>.00001?0:stuck+dt
      p=next
    } else if (stuck) {stuck=0;dirty=true}
    if(third&&actor){
      if(gesture>0){gesture-=dt;actor.tick(dt)}
      else actor.walk(dt,moved,stage.settings.playing,shift||fast)
      if(stage.settings.playing||gesture>0)dirty=true
    }
    if (Math.abs(eye-p.y)>.001) {
      eye=MathUtils.damp(eye,p.y,18,dt)
      dirty=true
    }
    if (dirty) draw()
  }
  if (!jump(0)) {
    input.dispose()
    throw new Error(place.name+'入口没有可行走地面')
  }
  frame=requestAnimationFrame(update)
  return {
    jump,stick:input.stick,pause:input.pause,resize:()=>{dirty=true},dress,switchView,wave,
    north(){yaw=model.rotation.y+place.yaw;pitch=0;dirty=true},
    fast(){fast=!fast;dirty=true},
    dispose(){
      live=false;job?.abort();actor?.dispose()
      contact.removeFromParent();contact.geometry.dispose();contact.material.dispose()
      cancelAnimationFrame(frame);input.dispose()
    }
  }
}
