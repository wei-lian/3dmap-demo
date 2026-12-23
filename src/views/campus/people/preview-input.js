import { MathUtils } from 'three'

// x、y 是基础取景框左上角的归一化坐标。保持指尖下的织纹位置不变，双指也可平移。
export function cropView(view,ratio,from,to=from){
  const scale=MathUtils.clamp(view.scale*ratio,1,2.6)
  const shift=k=>MathUtils.clamp(view[k]+from[k]/view.scale-to[k]/scale,0,1-1/scale)
  return {scale,x:shift('x'),y:shift('y')}
}

export function bindPreviewInput(canvas,camera,rotate,request){
  const contacts=new Map(),events=new AbortController()
  const options={signal:events.signal}
  let view={scale:1,x:0,y:0}
  const pt=e=>({x:e.clientX,y:e.clientY})
  function zoom(ratio,start,end=start){
    const rect=canvas.getBoundingClientRect()
    if(!rect.width||!rect.height)return
    const local=p=>({x:(p.x-rect.left)/rect.width,y:(p.y-rect.top)/rect.height})
    view=cropView(view,ratio,local(start),local(end))
    apply()
  }
  function pinch(){
    const [a,b]=contacts.values()
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(6,Math.hypot(a.x-b.x,a.y-b.y))}
  }
  function start(e){
    if(e.button!==0||contacts.size>=2)return
    e.preventDefault()
    contacts.set(e.pointerId,pt(e))
    canvas.setPointerCapture(e.pointerId)
  }
  function move(e){
    const old=contacts.get(e.pointerId)
    if(!old)return
    const pair=contacts.size===2?pinch():null
    const next=pt(e)
    if(old.x===next.x&&old.y===next.y)return
    contacts.set(e.pointerId,next)
    if(pair){
      const after=pinch()
      zoom(after.d/pair.d,pair,after)
    }else rotate((next.x-old.x)/view.scale,(next.y-old.y)/view.scale)
  }
  function reset(){
    view={scale:1,x:0,y:0}
    apply()
  }
  // 在同一机位裁取投影视野，放大衣料时相机不会穿入前襟或竹笠。
  function apply(){
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h)return
    const {x,y,scale}=view
    if(scale===1)camera.clearViewOffset()
    else camera.setViewOffset(w,h,x*w,y*h,w/scale,h/scale)
    request()
  }
  canvas.addEventListener('pointerdown',start,options)
  canvas.addEventListener('pointermove',move,options)
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    canvas.addEventListener(type,e=>contacts.delete(e.pointerId),options)
  }
  canvas.addEventListener('wheel',e=>{
    if(e.ctrlKey||e.metaKey)return
    e.preventDefault()
    const step=e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1
    zoom(Math.exp(-MathUtils.clamp(e.deltaY*step,-210,210)*.0019),pt(e))
  },{...options,passive:false})
  canvas.addEventListener('dblclick',reset,options)
  return {reset,apply,dispose(){events.abort();contacts.clear()}}
}
