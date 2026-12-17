import {ref,computed,onMounted,onBeforeUnmount} from 'vue'

// 屏幕像素与插画坐标变换，支持鼠标拖动、滚轮和双指缩放。
export function usePaperMap(shell,host){
  const viewport=ref({w:0,h:0}), center=ref({x:600,z:409}),zoom=ref(1)
  const left=computed(()=>viewport.value.w>760 && !shell.value?.folded ? 320:0)
  const base=computed(()=>Math.min((viewport.value.w-left.value)/1160,viewport.value.h/834))
  const scale=computed(()=>base.value*zoom.value)
  const origin=computed(()=>({x:(viewport.value.w+left.value)/2,y:viewport.value.h/2}))
  const transform=computed(()=>'translate('+origin.value.x+' '+origin.value.y+') scale('+scale.value+') translate('+-center.value.x+' '+-center.value.z+')')
  const touches=new Map()
  let obs,dragged=false,frame
  function clamp(x,z){
    center.value={x:Math.max(0,Math.min(1200,x)),z:Math.max(0,Math.min(820,z))}
  }
  function magnify(factor,x=origin.value.x,y=origin.value.y){
    cancelAnimationFrame(frame)
    const before=scale.value
    zoom.value=Math.max(.75,Math.min(5,zoom.value*factor))
    const delta=1/before-1/scale.value
    clamp(center.value.x+(x-origin.value.x)*delta,center.value.z+(y-origin.value.y)*delta)
  }
  function wheel(e){
    const rect=host.value.getBoundingClientRect()
    magnify(e.deltaY<0?1.13:1/1.13,e.clientX-rect.left,e.clientY-rect.top)
  }
  function down(e){
    if(e.button!==0)return
    cancelAnimationFrame(frame)
    touches.set(e.pointerId,e)
    dragged=touches.size>1
  }
  function move(e){
    const prev=touches.get(e.pointerId)
    if(!prev)return
    const dx=e.clientX-prev.clientX,dy=e.clientY-prev.clientY
    if(!dragged && Math.hypot(dx,dy)<4)return
    dragged=true
    host.value.setPointerCapture(e.pointerId)
    if(touches.size===2){
      const other=[...touches.values()].find(t=>t!==prev)
      const delta=p=>Math.hypot(other.clientX-p.clientX,other.clientY-p.clientY)
      if(delta(prev)>1)magnify(delta(e)/delta(prev))
    }else clamp(center.value.x-dx/scale.value,center.value.z-dy/scale.value)
    touches.set(e.pointerId,e)
  }
  function up(e){touches.delete(e.pointerId)}
  function fly(x=600,z=409,target=1){
    cancelAnimationFrame(frame)
    const start=performance.now(),from=center.value,old=zoom.value
    function step(now){
      const t=1-(1-Math.max(0,Math.min(1,(now-start)/500)))**3
      clamp(from.x+(x-from.x)*t,from.z+(z-from.z)*t)
      zoom.value=old+(target-old)*t
      if(t<1)frame=requestAnimationFrame(step)
    }
    frame=requestAnimationFrame(step)
  }
  function follow(point){
    if(!touches.size)clamp(point.x,point.z-36)
  }
  onMounted(()=>{
    obs=new ResizeObserver(()=>{viewport.value={w:host.value.clientWidth,h:host.value.clientHeight}})
    obs.observe(host.value)
  })
  onBeforeUnmount(()=>{obs.disconnect();cancelAnimationFrame(frame)})
  return {transform,down,move,up,magnify,wheel,fly,follow,dragged:()=>dragged}
}
