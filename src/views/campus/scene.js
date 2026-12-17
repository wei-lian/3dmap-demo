import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { model,landscape,rise } from './models.js'

// 选取彼此分散的主路段，避免将行人与管线动画铺满每一条道路。
export function planTraffic(streets,{pedestrians=3,pipePulses=3}={}) {
  const long=streets
    .map((edge,index)=>({edge,index,length:Math.hypot(edge[1][0]-edge[0][0],edge[1][1]-edge[0][1])}))
    .filter(path=>path.length>=125)
    .sort((a,b)=>b.length-a.length)
  const selected=[]
  for(const path of long){
    const [[x,z],[u,v]]=path.edge
    const mx=(x+u)/2,mz=(z+v)/2
    if(selected.every(other=>{
      const [[a,b],[c,d]]=other.edge
      return Math.hypot((a+c)/2-mx,(b+d)/2-mz)>225
    }))selected.push(path)
    if(selected.length===Math.max(pedestrians,pipePulses))break
  }
  return selected.map((path,index)=>({...path,pedestrian:index<pedestrians,pulse:index<pipePulses}))
}

// 只保留少量漫步人物和设备管线脉冲，不生成重复巡回车辆。
function traffic(roads,pipes,streets) {
  const actors=[]
  const part=(parent,material,w,h,d,x,y,z)=>{
    const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({color:material}))
    m.position.set(x,y,z);parent.add(m);return m
  }
  for(const path of planTraffic(streets)){
    const {edge,index,length,pedestrian,pulse}=path
    const [[x,z],[u,v]]=edge
    const group=new T.Group(),lane=index%2?8:-8
    if(pedestrian){
      part(group,'#e45437',3.1,5,3.1,0,6,0)
      part(group,'#ffce9c',3.6,3.6,3.6,0,10.2,0)
      part(group,'#43785b',1.2,5,1.3,1.4,6.1,.3)
      for(const side of [-1,1])part(group,'#263951',.9,3.2,1,side*.95,1.7,0)
    }
    if(pulse)part(group,'#dbfbff',8,2,2,0,2,0)
    ;(pedestrian?roads:pipes).add(group)
    actors.push(time=>{
      const t=(time/(pedestrian?34:66)+index*.291)%1
      group.position.set(x+(u-x)*t-(v-z)*lane/length,pedestrian?1.2:2.6,z+(v-z)*t+(u-x)*lane/length)
      if(pedestrian){
        group.rotation.y=-Math.atan2(v-z,u-x)
        group.children.forEach((part,i)=>{
          if(i>2)part.rotation.z=Math.sin(time*4+i*Math.PI)*.26
        })
      }
    })
  }
  return t=>actors.forEach(move=>move(t))
}

// 按照用户选项渲染天气与光照，雨粒子使用一份动态顶点缓存。
function atmosphere(scene) {
  const sky=new T.HemisphereLight(0xcdeaff,0x6d80ac),sun=new T.DirectionalLight(0xfff2d0)
  sun.position.set(-450,620,350)
  scene.add(sky,sun)
  const data=new Float32Array(2400*6)
  for(let i=0;i<data.length;i+=6){
    data[i]=Math.random()*1800-300;data[i+1]=Math.random()*720;data[i+2]=Math.random()*1400-300
    data[i+3]=data[i]+2;data[i+4]=data[i+1]-13;data[i+5]=data[i+2]
  }
  const geometry=new T.BufferGeometry(),attr=new T.BufferAttribute(data,3)
  geometry.setAttribute('position',attr)
  const shower=new T.LineSegments(geometry,new T.LineBasicMaterial({color:0xaeceff,transparent:true,opacity:.48}))
  scene.add(shower)
  scene.fog=new T.FogExp2(0x091733,.00029)
  return (day,weather,dt)=>{
    shower.visible=weather==='雨天'
    sky.intensity=day?1.9:.95; sun.intensity=day?2.1:.36
    sky.color.set(day?0xe6f6ff:0x85baff)
    scene.fog.color.set(day?0xcee8ee:0x0a1c39)
    scene.background=scene.fog.color
    scene.fog.density=weather==='雾天'?.00068:shower.visible?.00044:.00025
    if(shower.visible) {
      for(let i=1;i<data.length;i+=6){
        data[i]=(data[i]+720-dt*420)%720;data[i+3]=data[i]-13
      }
      attr.needsUpdate=true
    }
  }
}

export function createScene(host,state,select,cancelFlight,campus,inspect,selectFloor) {
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'})
  const canvas=renderer.domElement
  host.append(canvas)
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(39,1,2,6500)
  const controls=new OrbitControls(camera,canvas)
  controls.minPolarAngle=.15;controls.maxPolarAngle=1.38
  controls.minDistance=180;controls.maxDistance=3300;controls.autoRotateSpeed=.85
  const {buildings,streets}=campus
  const {roads,pipes,context}=landscape(scene,campus),updateWeather=atmosphere(scene),move=traffic(roads,pipes,streets)
  const blocks=buildings.map(b=>model(b,scene))
  const center=new T.Vector3(570,13,462), offset=new T.Vector3(425,940,1330)
  let flight,frame,last=0,time=0,down,width,height,compact

  // 画面偏移为操作面板留出空间，保持镜头目标和点击拾取一致。
  function resize(){
    width=host.clientWidth; height=host.clientHeight; compact=width<=760
    const left=compact||state.folded?0:305
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.6))
    renderer.setSize(width,height)
    camera.setViewOffset(width,height,-left/2,0,width,height)
    camera.updateProjectionMatrix()
    offset.set(430,1050,1240).setLength(Math.min(3230,Math.max(1370,1610*height/(width-left-45))))
  }
  function fly(target,eye,instant=false){
    flight={target,eye,from:camera.position.clone(),origin:controls.target.clone(),progress:instant?1:0}
  }
  function home(instant=false){
    fly(center,center.clone().add(offset),instant)
  }
  // 预设视角不改变当前选择，建筑剖面使用近距离视角。
  function viewpoint(name){
    const target=controls.target.clone()
    const eye={top:[0,1,.16],east:[1,.71,.08],south:[0,.48,1],west:[-1,.68,.22]}[name]
    const distance=state.selected?Math.max(505,controls.getDistance()):offset.length()
    fly(target,target.clone().add(new T.Vector3(...eye).setLength(distance)))
  }
  function pan(enabled){
    controls.mouseButtons.LEFT=enabled?T.MOUSE.PAN:T.MOUSE.ROTATE
    controls.mouseButtons.RIGHT=enabled?T.MOUSE.ROTATE:T.MOUSE.PAN
    controls.touches.ONE=enabled?T.TOUCH.PAN:T.TOUCH.ROTATE
    controls.screenSpacePanning=false
  }
  function focus(b){
    const target=new T.Vector3(b.x,b.floors*rise*.5,b.center)
    const length=Math.max(415,b.floors*83,b.w*2.55)*(compact?Math.max(1,height/width*.78):1)
    fly(target,target.clone().add(new T.Vector3(.34,.45,1).setLength(length)))
  }
  function zoom(factor){
    flight=null
    camera.position.sub(controls.target).divideScalar(factor).add(controls.target)
  }
  // 按模型表面拾取，忽略拖拽和未显示的几何体。
  const ray=new T.Raycaster()
  canvas.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY]})
  canvas.addEventListener('click',e=>{
    if(!down || Math.hypot(e.clientX-down[0],e.clientY-down[1])>5 || !state.layers.buildings)return
    const rect=canvas.getBoundingClientRect()
    ray.setFromCamera(new T.Vector2((e.clientX-rect.left)/width*2-1,1-(e.clientY-rect.top)/height*2),camera)
    const visible=[]
    for(const m of blocks)if(m.root.visible){
      m.root.traverseVisible(obj=>{if(obj.isMesh)visible.push(obj)})
    }
    const hit=ray.intersectObjects(visible,false)[0]
    const choice=blocks.find(m=>m.root.getObjectById(hit?.object.id))
    if(!choice)return
    if(state.selected===choice.b.id){
      const machine=choice.machines.find(m=>m.unit.getObjectById(hit.object.id))
      if(machine && state.layers.devices){
        if(!state.floor)selectFloor(machine.dev.floor)
        inspect(machine.dev)
        return
      }
      const i=choice.decks.findIndex(d=>d.getObjectById(hit.object.id))
      if(i>=0)selectFloor(i+1)
    }else select(choice.b)
  })
  controls.addEventListener('start',()=>{flight=null;cancelFlight()})
  resize();home(true)
  const observer=new ResizeObserver(resize);observer.observe(host)
  const pos=new T.Vector3()
  // 将真实世界坐标投影到按钮，设备标签紧跟当前楼板。
  const occupied=[]
  function project(id,x,y,z){
    const label=host.querySelector('[data-mark="'+id+'"]')
    if(!label)return
    pos.set(x,y,z).project(camera)
    label.hidden=pos.z>1 || pos.z< -1
    const px=Math.round((1+pos.x)*width/2)
    let py=Math.round((1-pos.y)*height/2)
    if(!label.hidden && !state.selected){
      const half=(label.offsetWidth||86)/2
      const step=compact?26:34
      for(let i=0;i<8&&occupied.some(p=>Math.abs(p.x-px)<p.half+half+3&&Math.abs(p.y-py)<step);i++)py-=step
      occupied.push({x:px,y:py,half})
    }
    label.style.transform='translate('+px+'px,'+py+'px) translate(-50%,-100%)'
  }
  function render(now){
    frame=requestAnimationFrame(render)
    const dt=Math.max(0,Math.min(.16,(now-last)/1000));last=now
    if(document.hidden)return
    if(state.motion)time+=dt
    if(flight){
      flight.progress=Math.min(1,flight.progress+dt/1.05)
      const t=state.motion?T.MathUtils.smootherstep(flight.progress,0,1):1
      camera.position.lerpVectors(flight.from,flight.eye,t)
      controls.target.lerpVectors(flight.origin,flight.target,t)
      if(t===1)flight=null
    }
    controls.autoRotate=state.camera==='orbit'&&!flight
    controls.update(dt);camera.updateMatrixWorld()
    roads.visible=state.layers.roads;pipes.visible=state.layers.pipes
    move(time);updateWeather(state.day,state.weather,state.motion?dt:0)
    occupied.length=0
    for(const m of blocks){
      const {b}=m,selected=state.selected===b.id
      m.root.visible=state.layers.buildings&&(!state.selected||selected)
      context.visible=state.layers.buildings&&!state.selected
      m.open=state.motion?T.MathUtils.damp(m.open||0,+selected,5,dt):+selected
      m.shell.visible=m.open<.32;m.interior.visible=!m.shell.visible
      m.accent.color.set(state.color(b))
      m.shell.children.filter(c=>c.isInstancedMesh&&!c.material.isMeshBasicMaterial).forEach(c=>{
        c.material.color.set(state.mode==='status'&&state.color(b)==='#5bcaff'?'#ffffff':state.color(b))
      })
      if(m.interior.visible && selected){
        m.decks.forEach((deck,i)=>{
          deck.position.y=i*(14+(rise-14)*m.open)
          deck.visible=!state.floor||state.floor===i+1
          if(!state.floor)project('floor-'+(i+1),b.x,deck.position.y+18,b.center+b.d*.42)
        })
        for(const {dev,deck,unit} of m.machines){
          unit.visible=state.layers.devices
          unit.scale.setScalar(dev.id===state.activeDevice?1.26:1)
          if(unit.visible&&deck.visible&&state.floor)project(dev.id,b.x+dev.x*1.42,deck.position.y+25,b.center+dev.z)
        }
      }
      project(b.id,b.x,m.top+8,b.center)
    }
    renderer.render(scene,camera)
  }
  render(performance.now())
  function destroy(){
    cancelAnimationFrame(frame);observer.disconnect();controls.dispose()
    scene.traverse(obj=>{
      obj.geometry?.dispose();obj.material?.dispose();if(obj.isInstancedMesh)obj.dispose()
    })
    renderer.dispose();canvas.remove()
  }
  function floor(b,n){
    if(!n)return focus(b)
    const target=new T.Vector3(b.x,(n-1)*rise+10,b.center)
    fly(target,target.clone().add(new T.Vector3(.22,1,.88).setLength(Math.max(260,b.w*1.95,compact?410:0))))
  }
  return {home,focus,zoom,resize,destroy,viewpoint,pan,floor}
}
