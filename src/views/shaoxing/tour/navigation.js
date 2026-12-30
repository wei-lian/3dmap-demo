import { MathUtils, Spherical, Vector2, Vector3 } from 'three'
const clamp = MathUtils.clamp
const up = new Vector3(0,1,0)

export function blendPose(start,end,t) {
  const target=start.target.clone().lerp(end.target,t)
  const a=start.position.clone().sub(start.target),b=end.position.clone().sub(end.target)
  const r=a.length()*(b.length()/a.length())**t
  const p=new Spherical().setFromVector3(a),q=new Spherical().setFromVector3(b)
  const delta=Math.atan2(Math.sin(q.theta-p.theta),Math.cos(q.theta-p.theta))
  const position=new Vector3().setFromSphericalCoords(r,MathUtils.lerp(p.phi,q.phi,t),p.theta+t*delta).add(target)
  return { target,position,fov:MathUtils.lerp(start.fov,end.fov,t) }
}

export function cameraInput(canvas,controls) {
  let pointer
  const keys=new Set()
  const mouse=new Vector2()
  const dispose=[]
  const listen=(target,event,fn,options)=>{
    target.addEventListener(event,fn,options)
    dispose.push(()=>target.removeEventListener(event,fn,options))
  }
  function orbit(dx,dy,pan) {
    const pose=controls.manual()
    if(!pose)return
    const {position,target}=pose
    const atEye=controls.isEye()
    const v=atEye?target.clone().sub(position):position.clone().sub(target)
    const s=new Spherical().setFromVector3(v)
    if(!atEye && pan) {
      const right=new Vector3(Math.cos(s.theta),0,-Math.sin(s.theta))
      const shift=right.clone().multiplyScalar(-dx).addScaledVector(new Vector3().crossVectors(right,up),-dy)
      shift.multiplyScalar(s.radius/canvas.clientHeight)
      position.add(shift);target.add(shift)
    } else {
      s.theta-=dx*.0042
      s.phi=clamp(s.phi+(atEye?1:-1)*dy*.0042,.15,atEye?2.84:1.38)
      if(atEye)target.copy(position).add(v.setFromSpherical(s))
      else position.copy(target).add(v.setFromSpherical(s))
    }
    controls.refresh()
  }
  function zoom(factor) {
    const pose=controls.manual()
    if(!pose)return
    if(controls.isEye())pose.fov=clamp(pose.fov*factor,30,84)
    else {
      const v=pose.position.clone().sub(pose.target)
      const d=clamp(v.length()*factor,controls.isCity()?.65:5,controls.isCity()?295:280)
      pose.position.copy(pose.target).add(v.setLength(d))
    }
    controls.refresh()
  }
  function onPointerDown(e){
    if(pointer || e.button>2)return
    pointer={id:e.pointerId,x:e.clientX,y:e.clientY,pan:e.button!==0||e.shiftKey,drag:false}
    canvas.setPointerCapture(e.pointerId)
  }
  function onPointerMove(e){
    if(pointer?.id!==e.pointerId)return
    const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y
    if(!pointer.drag && Math.hypot(dx,dy)<4)return
    pointer.drag=true
    orbit(dx,dy,pointer.pan)
    pointer.x=e.clientX;pointer.y=e.clientY
  }
  function onPointerUp(e){
    if(pointer?.id!==e.pointerId)return
    if(!pointer.drag&&e.button===0) {
      const rect=canvas.getBoundingClientRect()
      mouse.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2)
      controls.pick(mouse)
    }
    pointer=null
  }
  function onKey(e) {
    if(e.ctrlKey||e.altKey||e.metaKey||e.target.closest?.('input,select,textarea,[contenteditable]'))return
    if(!['KeyW','KeyS','KeyA','KeyD'].includes(e.code)||!controls.walkable())return
    if(!controls.manual())return
    keys.add(e.code);controls.refresh()
    e.preventDefault()
  }
  function step(pose,world,dt) {
    if(!keys.size||!controls.walkable())return
    const x=Number(keys.has('KeyD'))-Number(keys.has('KeyA'))
    const z=Number(keys.has('KeyW'))-Number(keys.has('KeyS'))
    if(!x&&!z)return
    const {position,target}=pose
    const ahead=target.clone().sub(position)
    ahead.y=0;ahead.normalize()
    const diff=ahead.clone().cross(up).multiplyScalar(x).addScaledVector(ahead,z)
      .normalize().multiplyScalar(Math.min(.12,dt)*2.58).applyAxisAngle(up,-world.root.rotation.y)
    const foot=world.root.worldToLocal(position.clone())
    foot.y-=1.63
    const next=world.ground.advance(foot,diff.x,diff.z)
    const p=world.toWorld([next.x,next.y+1.63,next.z])
    target.add(p.clone().sub(position));position.copy(p)
  }
  const reset=()=>{keys.clear();pointer=null}
  listen(canvas,'pointerdown',onPointerDown)
  listen(canvas,'pointermove',onPointerMove)
  listen(canvas,'pointerup',onPointerUp)
  listen(canvas,'lostpointercapture',()=>{pointer=null})
  listen(canvas,'contextmenu',e=>e.preventDefault())
  listen(canvas,'wheel',e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY,-140,140)*.0016))},{passive:false})
  listen(window,'keydown',onKey)
  listen(window,'keyup',e=>keys.delete(e.code))
  listen(window,'blur',reset)
  return {reset,zoom,step,get moving(){return keys.size>0},destroy(){dispose.forEach(f=>f())}}
}
