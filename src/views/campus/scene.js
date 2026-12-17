import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { buildings,streets } from './campus-data.js'
import { model,landscape,rise } from './models.js'

// 移动车辆、行人及管线脉冲分别跟随可见图层。
function traffic(roads,pipes) {
  const actors=[]
  const part=(parent,material,w,h,d,x,y,z)=>{
    const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({color:material}))
    m.position.set(x,y,z);parent.add(m);return m
  }
  streets.forEach(([[x,z],[u,v]],i)=>{
    for(let j=0;j<6;j++){
      const group=new T.Group(),car=j<2,pulse=j>3
      if(pulse) part(group,'#f4feff',24,4,4,0,5,0)
      else if(car){
        part(group,j?'#ffaf45':'#a6d4ff',15,5,7,0,5,0)
        part(group,'#2c4560',9,3,6,-1,9,0)
        part(group,'#fffcbe',2,2,6,7,5,0)
      }else{
        part(group,j%2?'#ff9660':'#48d0ff',3,5,3,0,7,0)
        part(group,'#ffdbb4',3,3,3,0,11,0)
        for (const s of [-1,1]) part(group,'#172e50',1,4,1,0,4,s)
      }
      const sign=j%2?1:-1, length=u-x+v-z
      group.rotation.y=(sign>0?0:Math.PI)-(x===u?Math.PI/2:0)
      ;(pulse?pipes:roads).add(group)
      actors.push(time=>{
        const fraction=(time*(pulse?90:car?42:12)/length+(i*7+j*13)*.173)%1
        const t=sign>0?fraction:1-fraction,offset=pulse?0:sign*(car?6:15)
        group.position.set(x+(u-x)*t+(x===u?-offset:0),0,z+(v-z)*t+(z===v?offset:0))
        if(!car&&!pulse) group.children.slice(2).forEach((leg,k)=>{leg.rotation.z=Math.sin(time*8+k*Math.PI)*.65})
      })
    }
  })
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

export function createScene(host,state,select,cancelFlight) {
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'})
  const canvas=renderer.domElement
  host.append(canvas)
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(39,1,2,6500)
  const controls=new OrbitControls(camera,canvas)
  controls.minPolarAngle=.15;controls.maxPolarAngle=1.38
  controls.minDistance=180;controls.maxDistance=3300;controls.autoRotateSpeed=.85
  const {roads,pipes}=landscape(scene), updateWeather=atmosphere(scene),move=traffic(roads,pipes)
  const blocks=buildings.map(b=>model(b,scene))
  const center=new T.Vector3(600,18,425), offset=new T.Vector3(425,940,1330)
  let flight,frame,last=0,time=0,down,width,height,compact

  // 画面偏移为操作面板留出空间，保持镜头目标和点击拾取一致。
  function resize(){
    width=host.clientWidth; height=host.clientHeight; compact=width<=760
    const left=compact||state.folded?0:305
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.6))
    renderer.setSize(width,height)
    camera.setViewOffset(width,height,-left/2,0,width,height)
    camera.updateProjectionMatrix()
    offset.set(390,1000,1270).setLength(Math.min(3230,Math.max(1440,1840*height/(width-left-70))))
  }
  function fly(target,eye,instant=false){
    flight={target,eye,from:camera.position.clone(),origin:controls.target.clone(),progress:instant?1:0}
  }
  function home(instant=false){fly(center,center.clone().add(offset),instant)}
  function focus(b){
    const target=new T.Vector3(b.x,b.floors*rise*.5,b.center)
    const length=Math.max(490,b.floors*90,b.w*2.45)*(compact?Math.max(1,height/width*.78):1)
    fly(target,target.clone().add(new T.Vector3(.45,.59,1).setLength(length)))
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
    const hit=ray.intersectObjects(blocks.map(m=>m.shell.visible?m.shell:m.interior))[0]
    const choice=blocks.find(m=>m.root.getObjectById(hit?.object.id))
    if(choice)select(choice.b)
  })
  controls.addEventListener('start',()=>{flight=null;cancelFlight()})
  resize();home(true)
  const observer=new ResizeObserver(resize);observer.observe(host)
  const pos=new T.Vector3()
  // 将真实世界坐标投影到按钮，设备标签紧跟当前楼板。
  function project(id,x,y,z){
    const label=host.querySelector('[data-mark="'+id+'"]')
    if(!label)return
    pos.set(x,y,z).project(camera)
    label.hidden=pos.z>1 || pos.z< -1
    label.style.transform='translate('+Math.round((1+pos.x)*width/2)+'px,'+Math.round((1-pos.y)*height/2)+'px) translate(-50%,-100%)'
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
    for(const m of blocks){
      const {b}=m,selected=state.selected===b.id
      m.root.visible=state.layers.buildings
      m.open=state.motion?T.MathUtils.damp(m.open||0,+selected,5,dt):+selected
      m.shell.visible=m.open<.32;m.interior.visible=!m.shell.visible
      m.accent.color.set(state.color(b))
      m.shell.children.filter(c=>c.isInstancedMesh&&!c.material.isMeshBasicMaterial).forEach(c=>{
        c.material.color.set(state.mode==='status'&&state.color(b)==='#5bcaff'?'#ffffff':state.color(b))
      })
      if(m.interior.visible){
        m.decks.forEach((deck,i)=>{deck.position.y=i*(20+(rise-20)*m.open)})
        for(const {dev,deck,unit} of m.machines){
          unit.visible=state.layers.devices
          if(unit.visible)project(dev.id,b.x+dev.x,deck.position.y+21,b.center+dev.z)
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
  return {home,focus,zoom,resize,destroy}
}
