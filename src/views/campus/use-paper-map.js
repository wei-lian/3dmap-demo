import { shallowRef, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { frameCamera, gestureView, limitView, wheelZoom } from './paper-camera.js'

export function usePaperMap(shell, host, detail, home={x:600,z:409,zoom:1}) {
  const viewport = shallowRef({w:0,h:0,left:0,right:0})
  const homeAt = width => typeof home==='function' ? home(width) : home
  const center = shallowRef({...homeAt(window.innerWidth)})
  const camera = frameCamera(center.value, next => { center.value = next })
  const distant = computed(() => center.value.zoom < .71)
  const outside = computed(() => distant.value || center.value.x < 30 || center.value.x > 1170 ||
    center.value.z < 0 || center.value.z > 890)
  // 以两侧面板之间的可用空间取景，窄屏给底部详情抽屉留出空间。
  const bounds = computed(() => {
    const {w,h} = viewport.value
    const compact = w <= 760
    const left = !compact && !shell.value?.folded ? viewport.value.left : 0
    const right = !compact && detail.value ? viewport.value.right : 0
    const base = Math.max(.1, Math.min((w-left-right)/1160,h/834))
    const lower = Math.min(.68,Math.max(.46,w/4700/base,h/3600/base))
    const origin = {x:(w+left-right)/2, y:h*(compact && detail.value ? .30 : .5)}
    return {w,h,base,lower,origin,left,right}
  })
  // 底图、路线和交互标注共用同一帧的相机，避免各层错位。
  const view = computed(() => {
    const {w,h,base,origin,left,right} = bounds.value
    const scale = base * center.value.zoom
    const x = origin.x - center.value.x*scale, y = origin.y - center.value.z*scale
    return {w,h,scale,x,y,left,right,transform:'translate3d('+x+'px,'+y+'px,0) scale('+scale+')',
      overlay:'translate('+x+' '+y+') scale('+scale+')'}
  })
  // 横竖屏切换时只重排全景，保留手动浏览中的位置与倍率。
  watch(bounds, (value,previous) => {
    const oldHome=homeAt(previous.w || window.innerWidth)
    const current=camera.read()
    const atHome=current.x===oldHome.x&&current.z===oldHome.z&&current.zoom===oldHome.zoom
    camera.set(limitView(atHome ? homeAt(value.w) : current,value))
  }, {flush:'sync'})

  // 连续缩放时复用已绘制的图层，倍率稳定后按最终尺寸重新栅格化 SVG。
  const detailScale = shallowRef(1)
  let settle
  watch(() => view.value.scale, scale => {
    clearTimeout(settle)
    if (scale < detailScale.value * .8) detailScale.value = 1
    if (scale > 1.15) settle = setTimeout(() => { detailScale.value = Math.min(3.5,scale) },250)
  })

  const touches = new Map()
  let obs, rect, dragged = false, flight = 0
  function interrupt() {
    if (flight) cancelAnimationFrame(flight)
    flight = 0
  }
  function magnify(factor,x=bounds.value.origin.x,y=bounds.value.origin.y,dx=0,dy=0) {
    interrupt()
    camera.queue(gestureView(camera.read(),bounds.value,factor,x,y,dx,dy))
  }
  function wheel(e) {
    if (!e.deltaY) return
    magnify(wheelZoom(e),e.clientX-rect.left,e.clientY-rect.top)
    return true
  }
  function down(e) {
    if (e.button !== 0 || touches.size >= 2) return
    interrupt()
    rect = host.value.getBoundingClientRect()
    touches.set(e.pointerId,e)
    dragged = touches.size > 1
  }
  function move(e) {
    const prev = touches.get(e.pointerId)
    if (!prev) return
    const dx = e.clientX-prev.clientX, dy = e.clientY-prev.clientY
    if (!dragged && Math.hypot(dx,dy)<4) return
    dragged = true
    if (!host.value.hasPointerCapture(e.pointerId)) host.value.setPointerCapture(e.pointerId)
    if (touches.size === 2) {
      const other = [...touches.values()].find(t => t !== prev)
      const span = p => Math.hypot(other.clientX-p.clientX,other.clientY-p.clientY)
      const before = span(prev)
      magnify(before > 1 ? span(e)/before : 1,
        (other.clientX+prev.clientX)/2-rect.left,(other.clientY+prev.clientY)/2-rect.top,dx/2,dy/2)
    } else magnify(1,undefined,undefined,dx,dy)
    touches.set(e.pointerId,e)
    return true
  }
  function up(e) { touches.delete(e.pointerId) }
  function fly(x,z,target) {
    const startView=homeAt(bounds.value.w)
    x ??= startView.x
    z ??= startView.z
    target ??= startView.zoom
    interrupt()
    const start = performance.now(), from = camera.read()
    function step(now) {
      const t = 1-(1-Math.max(0,Math.min(1,(now-start)/500)))**3
      camera.set(limitView({
        x:from.x+(x-from.x)*t, z:from.z+(z-from.z)*t, zoom:from.zoom+(target-from.zoom)*t
      },bounds.value))
      flight = t<1 ? requestAnimationFrame(step) : 0
    }
    flight = requestAnimationFrame(step)
  }
  function follow(point) {
    if (!touches.size && !flight) {
      camera.set(limitView({x:point.x,z:point.z-36,zoom:camera.read().zoom},bounds.value))
    }
  }
  onMounted(() => {
    function resize() {
      const style = getComputedStyle(host.value)
      rect = host.value.getBoundingClientRect()
      viewport.value = {
        w:host.value.clientWidth,h:host.value.clientHeight,
        left:(parseFloat(style.scrollPaddingLeft)||312)+20,right:(parseFloat(style.scrollPaddingRight)||340)+20
      }
    }
    resize()
    obs = new ResizeObserver(resize)
    obs.observe(host.value)
  })
  onBeforeUnmount(() => {
    obs?.disconnect()
    clearTimeout(settle)
    interrupt()
    camera.stop()
    touches.clear()
  })
  return {snapshot:camera.read,view,detailScale,down,move,up,magnify,wheel,fly,follow,distant,outside,dragged:()=>dragged}
}
