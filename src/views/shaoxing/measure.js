import { Raycaster, Vector2, Vector3 } from 'three'

// Raycasting the visible mesh uses model metres. A drag always belongs to orbit
// controls, so rotating or panning cannot accidentally advance the measurement.
export function measureSite(canvas,camera,getRoot,svg,onResult){
  const ray=new Raycaster(),pointer=new Vector2(),points=[]
  const stroke=svg.querySelector('line'),ends=svg.querySelectorAll('circle')
  let start,enabled=false
  function down(event){
    start=enabled&&event.isPrimary&&event.button===0?[event.clientX,event.clientY]:null
  }
  function pick(event){
    const root=getRoot()
    if(!enabled||!start||!root||Math.hypot(start[0]-event.clientX,start[1]-event.clientY)>4)return
    start=null
    const rect=canvas.getBoundingClientRect()
    pointer.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2)
    ray.setFromCamera(pointer,camera)
    const hit=ray.intersectObject(root,true)[0]
    if(!hit)return
    if(points.length===2)points.length=0
    points.push(hit.point)
    onResult(points.length===2?points[0].distanceTo(points[1]).toFixed(2):'')
    draw()
  }
  function draw(){
    if(!enabled)return
    const width=canvas.clientWidth,height=canvas.clientHeight
    const p=new Vector3()
    stroke.style.display=points.length===2?'':'none'
    for(let i=0;i<ends.length;i++){
      const dot=ends[i]
      if(!points[i]){dot.style.display='none';continue}
      p.copy(points[i]).project(camera)
      const x=(p.x+1)*width/2,y=(1-p.y)*height/2
      dot.style.display=p.z>1||p.z< -1?'none':''
      if(dot.style.display==='none')stroke.style.display='none'
      dot.setAttribute('cx',x);dot.setAttribute('cy',y)
      stroke.setAttribute('x'+(i+1),x);stroke.setAttribute('y'+(i+1),y)
    }
  }
  function reset(value){
    points.length=0
    enabled=value
    start=null
    onResult(null)
    draw()
  }
  canvas.addEventListener('pointerdown',down)
  canvas.addEventListener('pointerup',pick)
  return {draw,reset,destroy(){
    canvas.removeEventListener('pointerdown',down)
    canvas.removeEventListener('pointerup',pick)
  }}
}
