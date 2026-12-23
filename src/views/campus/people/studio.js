import * as T from 'three'
import { bindPreviewInput } from './preview-input.js'
import { createActor } from './actor.js'
import { personFor } from './roster.js'

// 环形地台和软阴影与人物同处世界坐标内，改变俯角时仍贴在脚下。
function turntable(){
  const group=new T.Group()
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=128
  const ctx=canvas.getContext('2d')
  const glow=ctx.createRadialGradient(64,64,5,64,64,64)
  glow.addColorStop(0,'#001427f0')
  glow.addColorStop(.55,'#051b3788')
  glow.addColorStop(1,'#02172a00')
  ctx.fillStyle=glow
  ctx.fillRect(0,0,128,128)
  const map=new T.CanvasTexture(canvas)
  const shadow=new T.Mesh(new T.PlaneGeometry(.9,.58),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
  shadow.rotation.x=-Math.PI/2
  shadow.position.set(0,.002,.032)
  group.add(shadow)
  for(const [inner,outer,color,opacity] of [[0,.69,0x5aaaf5,.13],[.66,.667,0x7cecff,.85],[.696,.70,0x5fcfff,.48],[.78,.782,0x7cd8ff,.28]]){
    const ring=new T.Mesh(new T.RingGeometry(inner,outer,112),new T.MeshBasicMaterial({color,opacity,transparent:true,depthWrite:false}))
    ring.rotation.x=-Math.PI/2
    group.add(ring)
  }
  return group
}

export function createStudio(host,onLoss,onRotate){
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'})
  const camera=new T.PerspectiveCamera(24,1,.04,32),scene=new T.Scene()
  const stage=turntable()
  scene.add(stage,new T.HemisphereLight(0xf4f8ff,0xffdfca,1.57))
  // 主光保留肤色，背光沿发丝和肩线勾边。
  for(const [color,intensity,x,y,z] of [
    [0xffeee5,2.1,-4,5.8,4.5],[0xe1eeff,.78,4,1.8,3],[0x9edfff,2.8,2,3,-3]
  ]){
    const light=new T.DirectionalLight(color,intensity)
    light.position.set(x,y,z)
    scene.add(light)
  }
  const canvas=renderer.domElement
  host.append(canvas)
  canvas.setAttribute('aria-hidden','true')
  canvas.addEventListener('webglcontextlost',onLoss)
  let actor,controller,disposed=false,frame=0,last=0,yaw=.22,tilt=.045,zoom=0,wantedZoom=0
  let fabric=0,wantedFabric=0
  let playing=true,motion='Idle',height=1.8,look

  function draw(now){
    frame=0
    if(disposed||document.hidden)return
    const dt=Math.min(.07,Math.max(0,(now-last)/1000))
    last=now
    if(playing)actor?.tick(dt)
    zoom=T.MathUtils.damp(zoom,wantedZoom,14,dt)
    if(Math.abs(zoom-wantedZoom)<.001)zoom=wantedZoom
    fabric=T.MathUtils.damp(fabric,wantedFabric,14,dt)
    if(Math.abs(fabric-wantedFabric)<.001)fabric=wantedFabric
    if(actor)actor.root.rotation.y=yaw
    const child=look?.id==='whale',student=look?.id==='whale-student',scholar=look?.id==='luyou'
    const close=child?1.04:scholar?.83:student?.86:.69
    // 衣纹取景以衣身为中心。学生夹克、蓝裙和持书长衫的腰线高度各不相同。
    const clothHeight=child?.439:scholar?.67:student?.94:look?.id==='whale-adult'?1.04:height*.695
    const clothSpan=child?.556:scholar?.53:.62
    const whole=Math.max(height*1.18,(motion==='Wave'?1.6:1.3)/camera.aspect)
    const face=Math.max(close,close*(child?.98:.83)/camera.aspect)
    const detail=Math.max(clothSpan,(child?.53:scholar?.493:.47)/camera.aspect)
    const span=T.MathUtils.lerp(T.MathUtils.lerp(whole,face,zoom),detail,fabric)
    const distance=span/(2*Math.tan(T.MathUtils.degToRad(camera.fov*.5)))
    const faceHeight=(actor?.eye||1.6)+(child?.084:scholar?-.014:student?.036:look?.id==='whale-adult'?.012:-.096)
    const y=T.MathUtils.lerp(T.MathUtils.lerp(height*.51,faceHeight,zoom),clothHeight,fabric)
    const pitch=tilt+(1-zoom)*(1-fabric)*.075
    camera.position.set(0,y+Math.sin(pitch)*distance,Math.cos(pitch)*distance)
    camera.lookAt(0,y,0)
    renderer.render(scene,camera)
    if((playing&&actor)||zoom!==wantedZoom||fabric!==wantedFabric)request()
  }
  function request(){
    if(!disposed&&!frame)frame=requestAnimationFrame(draw)
  }
  function resize(){
    if(!host.clientWidth||!host.clientHeight)return
    camera.aspect=host.clientWidth/host.clientHeight
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(1.7,devicePixelRatio))
    renderer.setSize(host.clientWidth,host.clientHeight)
    input.apply()
  }
  const input=bindPreviewInput(canvas,camera,(dx,dy)=>{
    onRotate()
    yaw+=dx*.012
    tilt=T.MathUtils.clamp(tilt+dy*.003,-.066,.36)
    request()
  },request)
  document.addEventListener('visibilitychange',request)
  const observer=new ResizeObserver(resize)
  observer.observe(host)
  resize()
  return {
    async select(style){
      controller?.abort()
      actor?.dispose()
      actor=null
      const job=controller=new AbortController()
      look={...style}
      height=personFor(style.id).height/100+.045
      request()
      const next=await createActor(style,job.signal,true)
      if(disposed||job.signal.aborted){next.dispose();return false}
      actor=next
      scene.add(actor.root)
      actor.dress(look)
      actor.action(motion,true)
      request()
      return true
    },
    dress(style){look={...style};actor?.dress(look);request()},
    action(name){motion=name;actor?.action(name,true);request()},
    play(value){playing=value;request()},
    view(value){yaw=value;tilt=wantedZoom||wantedFabric?0:-.066;request()},
    reset(){yaw=.22;tilt=.045;request()},
    focus(mode,smooth=true){
      input.reset()
      wantedZoom=Number(mode==='face')
      wantedFabric=Number(mode==='cloth')
      if(!smooth){zoom=wantedZoom;fabric=wantedFabric}
      request()
    },
    destroy(){
      disposed=true
      controller?.abort()
      cancelAnimationFrame(frame)
      observer.disconnect()
      document.removeEventListener('visibilitychange',request)
      canvas.removeEventListener('webglcontextlost',onLoss)
      input.dispose()
      actor?.dispose()
      stage.traverse(n=>{
        n.geometry?.dispose()
        n.material?.map?.dispose()
        n.material?.dispose()
      })
      renderer.dispose()
      canvas.remove()
    }
  }
}
