const keys=new Set(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','KeyC','KeyR','KeyF','KeyP','KeyB','KeyX','Space',
  'ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight'])

// 键盘、触屏摇杆与画布拖动互不抢占指针；失焦、开弹框和离开页面时释放所有输入。
export function bindInput(canvas,actions){
  const held=new Set(),listeners=new AbortController()
  const {signal}=listeners
  let stickX=0,stickY=0,drag,paused=false
  const busy=()=>paused||document.hidden||document.querySelector('dialog[open]')
  function clear(){
    stickX=stickY=0
    held.clear()
    if(drag&&canvas.hasPointerCapture(drag.id))canvas.releasePointerCapture(drag.id)
    drag=null
  }
  function onKey(e){
    if(!keys.has(e.code)||busy()||e.ctrlKey||e.metaKey||e.altKey||
       e.target.closest?.('input,textarea,select,[contenteditable=true]'))return
    e.preventDefault()
    if(!e.repeat){
      if(e.code==='KeyC')actions.switchView()
      if(e.code==='KeyR')actions.restart()
      if(e.code==='KeyF')actions.wave()
      if(e.code==='KeyP')actions.toggleTrip()
      if(e.code==='KeyB')actions.bow()
      if(e.code==='KeyX')actions.toggleCrouch?.()
      if(e.code==='Space')actions.jump?.()
    }
    held.add(e.code)
  }
  window.addEventListener('keydown',onKey,{signal})
  window.addEventListener('keyup',e=>held.delete(e.code),{signal})
  window.addEventListener('blur',clear,{signal})
  document.addEventListener('visibilitychange',clear,{signal})
  canvas.addEventListener('pointerdown',e=>{
    if(busy()||drag||e.button!==0)return
    drag={id:e.pointerId,x:e.clientX,y:e.clientY}
    canvas.setPointerCapture(e.pointerId)
  },{signal})
  canvas.addEventListener('pointermove',e=>{
    if(busy()||e.pointerId!==drag?.id)return
    const k=e.pointerType==='touch'?.0058:.0042
    actions.turn((e.clientX-drag.x)*k,(drag.y-e.clientY)*k)
    drag.x=e.clientX
    drag.y=e.clientY
  },{signal})
  for(const name of ['pointerup','pointercancel','lostpointercapture']){
    canvas.addEventListener(name,e=>{if(e.pointerId===drag?.id)drag=null},{signal})
  }
  canvas.addEventListener('wheel',e=>{
    if(busy())return
    e.preventDefault()
    actions.zoom(Math.sign(e.deltaY))
  },{passive:false,signal})
  const pressed=(a,b)=>Number(held.has(a)||held.has(b))
  function read(){
    const frozen=busy()
    if(frozen)clear()
    return {
      right:stickX+pressed('KeyD','ArrowRight')-pressed('KeyA','ArrowLeft'),
      forward:stickY+pressed('KeyW','ArrowUp')-pressed('KeyS','ArrowDown'),
      rotate:pressed('KeyE')-pressed('KeyQ'),
      fast:!!pressed('ShiftLeft','ShiftRight'),frozen
    }
  }
  return {read,clear,
    stick(x,y){stickX=x;stickY=y},
    pause(enabled){paused=enabled;clear()},
    dispose(){clear();listeners.abort()}}
}
