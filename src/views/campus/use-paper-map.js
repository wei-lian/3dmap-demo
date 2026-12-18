import {ref,computed,onMounted,onBeforeUnmount,watch} from 'vue'

// 屏幕像素与插画坐标变换，支持鼠标拖动、滚轮和双指缩放。
export function usePaperMap(shell,host,detail){
  const viewport=ref({w:0,h:0,left:0,right:0}), center=ref({x:600,z:409}),zoom=ref(1)
  const distant=computed(()=>zoom.value<.71)
  const outside=computed(()=>distant.value || center.value.x < 30 || center.value.x > 1170 ||
    center.value.z < 0 || center.value.z > 890)
  // 以两侧面板之间的可用空间为取景范围，窄屏给底部详情抽屉留出空间。
  const compact=computed(()=>viewport.value.w<=760)
  const left=computed(()=>!compact.value && !shell.value?.folded ? viewport.value.left : 0)
  const right=computed(()=>!compact.value && detail.value ? viewport.value.right : 0)
  const base=computed(()=>Math.max(.1, Math.min((viewport.value.w-left.value-right.value)/1160,viewport.value.h/834)))
  // 屏幕比例较窄时，最远视角仍需落在已绘制的郊野范围内。
  const lower=computed(()=>Math.min(.68,Math.max(.46,viewport.value.w/4700/base.value,viewport.value.h/3600/base.value)))
  const scale=computed(()=>base.value*Math.max(lower.value,zoom.value))
  const origin=computed(()=>({x:(viewport.value.w+left.value-right.value)/2,y:viewport.value.h*(compact.value&&detail.value ? .30 : .5)}))
  const snapshot=()=>({...center.value,zoom:zoom.value})
  const transform=computed(()=>'translate('+origin.value.x+' '+origin.value.y+') scale('+scale.value+') translate('+-center.value.x+' '+-center.value.z+')')
  const touches=new Map()
  let obs,dragged=false,frame
  function clamp(x,z){
    const dx=Math.max(130,Math.min(1090,2480-viewport.value.w/(2*scale.value)))
    const dz=Math.max(220,Math.min(860,2040-viewport.value.h/(2*scale.value)))
    center.value={x:Math.max(600-dx,Math.min(600+dx,x)),z:Math.max(510-dz,Math.min(510+dz,z))}
  }
  watch(viewport,()=>clamp(center.value.x,center.value.z))
  function magnify(factor,x=origin.value.x,y=origin.value.y){
    cancelAnimationFrame(frame);frame=0
    const before=scale.value
    zoom.value=Math.max(lower.value,Math.min(5,Math.max(lower.value,zoom.value)*factor))
    const delta=1/before-1/scale.value
    clamp(center.value.x+(x-origin.value.x)*delta,center.value.z+(y-origin.value.y)*delta)
  }
  function wheel(e){
    const rect=host.value.getBoundingClientRect()
    magnify(e.deltaY<0?1.13:1/1.13,e.clientX-rect.left,e.clientY-rect.top)
  }
  function down(e){
    if(e.button!==0)return
    cancelAnimationFrame(frame);frame=0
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
      if(delta(prev)>1){
        const rect=host.value.getBoundingClientRect()
        magnify(delta(e)/delta(prev),(other.clientX+prev.clientX)/2-rect.left,(other.clientY+prev.clientY)/2-rect.top)
        clamp(center.value.x-dx/(2*scale.value),center.value.z-dy/(2*scale.value))
      }
    }else clamp(center.value.x-dx/scale.value,center.value.z-dy/scale.value)
    touches.set(e.pointerId,e)
  }
  function up(e){touches.delete(e.pointerId)}
  function fly(x=600,z=409,target=1){
    cancelAnimationFrame(frame);frame=0
    const start=performance.now(),from=center.value,old=zoom.value
    function step(now){
      const t=1-(1-Math.max(0,Math.min(1,(now-start)/500)))**3
      zoom.value=old+(target-old)*t
      clamp(from.x+(x-from.x)*t,from.z+(z-from.z)*t)
      frame=t<1?requestAnimationFrame(step):0
    }
    frame=requestAnimationFrame(step)
  }
  function follow(point){
    if(!touches.size && !frame)clamp(point.x,point.z-36)
  }
  onMounted(()=>{
    function resize(){
      const style=getComputedStyle(host.value)
      viewport.value={
        w:host.value.clientWidth,h:host.value.clientHeight,
        left:(parseFloat(style.scrollPaddingLeft)||312)+20,right:(parseFloat(style.scrollPaddingRight)||340)+20
      }
    }
    resize()
    obs=new ResizeObserver(resize)
    obs.observe(host.value)
  })
  onBeforeUnmount(()=>{obs.disconnect();cancelAnimationFrame(frame)})
  return {snapshot,transform,down,move,up,magnify,wheel,fly,follow,distant,outside,scale,dragged:()=>dragged}
}
