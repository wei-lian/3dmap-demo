import * as T from 'three'
import { buildMiniature } from './miniature.js'

const radians=T.MathUtils.degToRad
const initialAngles={nanshan:32,hexi:-24,hedong:33,lanting:26,shangyu:-34,songliuling:22}

// 最短环形距离，保证从最后一个切回第一个时舞台仍沿原方向滑动。
export function slotDistance(index,position,count){
  const n=(index-position)%count
  return n>count/2?n-count:n< -count/2?n+count:n
}

// 所有缩略图共用一个透明 WebGL 画布。只渲染可见槽位，暂停时按需重画。
export function createDeck(host,keys,index,animate,onError) {
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'})
  const scene=new T.Scene()
  const camera=new T.OrthographicCamera(-1,1,1,-1,1,6000)
  camera.position.set(0,0,2400)
  const sky=new T.HemisphereLight('#effbff','#9ab4f2',1.94)
  const sun=new T.DirectionalLight('#fff2cd',2.21)
  sun.position.set(-1,2,1.4)
  const rim=new T.DirectionalLight('#80e8ff',1.4)
  rim.position.set(1,.2,-1.5)
  scene.add(sky,sun,rim)
  const canvas=renderer.domElement
  canvas.setAttribute('aria-hidden','true')
  host.append(canvas)
  canvas.addEventListener('webglcontextlost',onError)
  let width=0,height=0,frame=0,last,clock=0
  let position=index,goal=index,yaw=0,pitch=0,zoom=1,turning=false,paused=false
  let disposed=false
  const cache=new Map()
  // 相机使用屏幕像素为单位。滑过中线时，模型缩放和光照同步过渡。
  function model(i){
    if(cache.has(i))return cache.get(i)
    const pivot=new T.Group(),surface=buildMiniature(keys[i])
    pivot.add(surface)
    scene.add(pivot)
    const entry={pivot,surface,radius:surface.geometry.boundingSphere.radius}
    cache.set(i,entry)
    return entry
  }
  function draw(now){
    frame=0
    if(paused||disposed||document.hidden)return
    const dt=Math.min(.1,Math.max(0,(now-(last??now))/1000))
    last=now
    const moving=animate()&&!turning
    if(moving)clock+=dt
    const next=T.MathUtils.damp(position,goal,10,dt)
    position=!animate()||Math.abs(next-goal)<.002?goal:next
    const phone=width<660
    const step=phone?.344:.375
    const size=Math.min(width*(phone?.825:.454),height*(phone?1.24:1.62))
    const off=phone?.328:.53
    for(let i=0;i<keys.length;i++){
      const slot=slotDistance(i,position,keys.length),dist=Math.abs(slot)
      if(dist>1.7){
        const model=cache.get(i)
        if(model)model.pivot.visible=false
        continue
      }
      const {pivot,surface,radius}=model(i)
      pivot.visible=true
      const center=1-T.MathUtils.smoothstep(dist,0,1)
      const scale=off+(zoom-off)*center
      const bob=animate()?Math.sin(clock*1.32+i*.65)*height*.009:0
      const y=phone?.342-.456*center:.022-.061*center
      pivot.position.set(slot*width*step,height*y+bob,-dist*200)
      pivot.scale.setScalar(size*scale/(2*radius))
      pivot.rotation.x=radians(33+pitch*center)
      surface.rotation.y=radians(initialAngles[keys[i]])+yaw*center+(animate()?Math.sin(clock*.31+i*1.25)*.145:0)
      const shade=.47+.53*center
      surface.material.color.setRGB(shade*shade,shade*.85+.15*center,.74+.26*center)
    }
    renderer.render(scene,camera)
    if(moving||position!==goal)request()
  }
  function request(){
    if(!disposed&&!paused&&!frame)frame=requestAnimationFrame(draw)
  }
  function update(){
    const w=host.clientWidth,h=host.clientHeight
    if(!w||!h||disposed)return
    width=w;height=h
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.65))
    renderer.setSize(w,h)
    Object.assign(camera,{left:-w/2,right:w/2,top:h/2,bottom:-h/2})
    camera.updateProjectionMatrix()
    request()
  }
  const observer=new ResizeObserver(update)
  observer.observe(host)
  document.addEventListener('visibilitychange',request)
  update()
  return {
    choose(next){
      goal+=slotDistance(next,goal,keys.length)
      turning=false;yaw=pitch=0;zoom=1
      request()
    },
    drag(dx,dy){
      turning=true
      yaw+=dx/Math.max(220,width*.42)*4.2
      pitch=T.MathUtils.clamp(pitch+dy*.18,-15,24)
      request()
    },
    release(){turning=false;request()},
    scale(amount){zoom=T.MathUtils.clamp(zoom+amount,.82,1.19);request()},
    pause(value){paused=value;last=undefined;if(!paused)request()},
    request,
    destroy(){
      disposed=true
      document.removeEventListener('visibilitychange',request)
      observer.disconnect()
      cancelAnimationFrame(frame)
      canvas.removeEventListener('webglcontextlost',onError)
      for(const {surface} of cache.values()){
        surface.geometry.dispose()
        surface.material.dispose()
      }
      cache.clear()
      renderer.dispose()
      canvas.remove()
    }
  }
}
