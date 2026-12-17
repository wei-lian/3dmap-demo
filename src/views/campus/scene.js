import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { model,landscape,rise,level,statuses } from './models.js'
import { roadWidth } from './campus-data.js'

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

// 轮廓、定位环和道路高亮独立于业务模型，无需进入射线拾取列表。
function effects(scene){
  const group=()=>{
    const root=new T.Group()
    root.visible=false
    scene.add(root)
    return root
  }
  function part(root,geometry,color,opacity=1){
    const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({
      color,opacity,transparent:opacity<1,depthWrite:false,fog:false,side:T.DoubleSide
    }))
    root.add(mesh)
    return mesh
  }
  function ring(root,radius,width,color,opacity){
    const entity=part(root,new T.RingGeometry(radius-width,radius,96),color,opacity)
    entity.rotation.x=-Math.PI/2
    return entity
  }
  const stage=group(),marker=group(),frame=group(),way=group(),preview=group()
  const grid=new T.GridHelper(2000,200,0x38c3ff,0x3282ba)
  grid.material.transparent=true
  grid.material.opacity=.26
  stage.add(grid)
  for(const r of [98,102,134]){
    ring(stage,r,r===102?2:.5,'#2ac5ff',r===102?.09:.34).position.y=.24
  }
  const halo=ring(marker,1,.074,'#55ecff',.92)
  const pulse=ring(marker,1,.038,'#55ecff',.8)
  const base=ring(marker,.96,.96,'#62eaff',.13)
  for(const side of [-1,1]){
    for(const edge of ['horizontal','vertical']){
      for(const haze of [false,true]){
        const stripe=part(frame,new T.BoxGeometry(1,1,1),haze?'#05baff':'#83fcff',haze?.21:1)
        stripe.userData={side,edge,haze}
      }
    }
  }
  function outline(b,y){
    frame.visible=true
    frame.position.set(b.x,y,b.center)
    for(const line of frame.children){
      const {side,edge,haze}=line.userData
      const thick=haze?3.6:1.05
      const horizontal=edge==='horizontal'
      line.scale.set(horizontal?b.w+4:thick,thick,horizontal?thick:b.d+4)
      line.position.set(horizontal?0:side*(b.w/2+1),0,horizontal?side*(b.d/2+1):0)
    }
  }
  function beacon(x,y,z,radius,color,time){
    marker.visible=true
    marker.position.set(x,y,z)
    marker.scale.setScalar(radius)
    const phase=time*.77%1
    pulse.scale.setScalar(1+phase*.35)
    pulse.material.opacity=.88*(1-phase)
    for(const piece of [halo,pulse,base])piece.material.color.set(color)
  }
  for(const strip of [way,preview]){
    const color=strip===way?'#34f6bd':'#61dbff'
    for(const side of [-1,0,1]){
      const line=part(strip,new T.BoxGeometry(1,.5,side===0?roadWidth:2.2),color,side===0?.48:1)
      line.position.z=side*roadWidth*.5
    }
  }
  function route(strip,segment){
    strip.visible=!!segment
    if(!segment)return
    const [[x,z],[u,v]]=segment
    strip.position.set((x+u)/2,3,(z+v)/2)
    strip.rotation.y=-Math.atan2(v-z,u-x)
    strip.scale.x=Math.hypot(u-x,v-z)
  }
  return {
    stage,outline,beacon,
    clear(){marker.visible=frame.visible=false},
    roads(chosen,hovered){route(way,chosen);route(preview,hovered===chosen?null:hovered)}
  }
}

export function createScene(host,state,select,cancelFlight,campus,inspect,selectFloor,{selectRoad,hover}={}) {
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'})
  const canvas=renderer.domElement
  host.append(canvas)
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(39,1,2,6500)
  const controls=new OrbitControls(camera,canvas)
  controls.minPolarAngle=.15;controls.maxPolarAngle=1.38
  controls.minDistance=46;controls.maxDistance=3900;controls.autoRotateSpeed=.85
  const {buildings,streets}=campus
  const terrain=new T.Group()
  scene.add(terrain)
  const {roads,pipes,context}=landscape(terrain,campus),updateWeather=atmosphere(scene),move=traffic(roads,pipes,streets)
  const blocks=buildings.map(b=>model(b,scene))
  const fx=effects(scene)
  const center=new T.Vector3(570,13,462)
  let flight,frame,last=0,time=0,down,width,height,compact,hovered

  function padding(){
    const left=compact||state.folded||state.detail?0:305
    const right=state.detail&&!compact?360:0
    const bottom=state.detail&&compact?height*.42:0
    const tags=state.selected&&!state.floor?(compact?90:118):0
    return {left,right,bottom,tags}
  }
  function shift(){
    const {left,right,bottom,tags}=padding()
    const x=(right+tags-left)/2,y=bottom/2
    if(camera.view?.offsetX!==x||camera.view?.offsetY!==y||camera.view?.fullWidth!==width||camera.view?.fullHeight!==height)
      camera.setViewOffset(width,height,x,y,width,height)
  }

  // 画面偏移为操作面板留出空间，保持镜头目标和点击拾取一致。
  function resize(){
    width=Math.max(1,host.clientWidth);height=Math.max(1,host.clientHeight);compact=width<=760
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.6))
    renderer.setSize(width,height)
    shift()
  }
  function fly(target,eye,instant=false){
    flight={target,eye,from:camera.position.clone(),origin:controls.target.clone(),progress:instant?1:0}
  }
  // 对包围盒的八个角分别计算视锥所需距离，避免窄屏楼层或标签被面板裁掉。
  function frameObject(target,direction,size,instant=false){
    const {left,right,bottom,tags}=padding()
    const usableW=Math.max(125,width-left-right-tags-(compact?24:95))
    const usableH=Math.max(120,height-bottom-(compact?126:145))
    const depth=new T.Vector3(...direction).normalize()
    const across=new T.Vector3().crossVectors(camera.up,depth).normalize()
    const upward=new T.Vector3().crossVectors(depth,across)
    const focal=height/Math.tan(T.MathUtils.degToRad(camera.fov/2))
    let length=controls.minDistance
    for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5]){
      const vertex=new T.Vector3(x*size[0],y*size[1],z*size[2])
      const required=focal*Math.max(Math.abs(vertex.dot(across))/usableW,Math.abs(vertex.dot(upward))/usableH)
      length=Math.max(length,vertex.dot(depth)+required)
    }
    fly(target,target.clone().add(depth.setLength(Math.min(length,controls.maxDistance))),instant)
  }
  function home(instant=false){frameObject(center,[.34,.91,1],[930,175,800],instant)}
  // 预设视角不改变当前选择，建筑剖面使用近距离视角。
  function viewpoint(name){
    const target=controls.target.clone()
    const eye={top:[0,1,.16],east:[1,.71,.08],south:[0,.48,1],west:[-1,.68,.22]}[name]
    if(eye)fly(target,target.clone().add(new T.Vector3(...eye).setLength(controls.getDistance())))
  }
  function pan(enabled){
    controls.mouseButtons.LEFT=enabled?T.MOUSE.PAN:T.MOUSE.ROTATE
    controls.mouseButtons.RIGHT=enabled?T.MOUSE.ROTATE:T.MOUSE.PAN
    controls.touches.ONE=enabled?T.TOUCH.PAN:T.TOUCH.ROTATE
    controls.screenSpacePanning=false
  }
  function focus(b){
    const h=(b.floors-1)*rise+24
    frameObject(new T.Vector3(b.x,h*.5,b.center),[.36,.39,1],[b.w+10,h,b.d+8])
  }
  function floor(b,n){
    if(!n)return focus(b)
    frameObject(new T.Vector3(b.x,(n-1)*rise+10,b.center),[.21,1,.86],[b.w+16,28,b.d+16])
  }
  function device(b,dev){
    const machine=blocks.find(m=>m.b.id===b.id)?.machines.find(m=>m.dev.id===dev.id)
    if(!machine)return
    const h=machine.unit.userData.height
    const target=new T.Vector3(b.x+dev.x,(dev.floor-1)*rise+(h+3)/2,b.center+dev.z)
    frameObject(target,[.46,.64,1],[38,36,28])
  }
  function road(index){
    if(!streets[index])return
    const [[x,z],[u,v]]=streets[index]
    const length=Math.hypot(u-x,v-z)
    const sign=u>=x?1:-1
    frameObject(new T.Vector3((x+u)/2,2,(z+v)/2),[sign*(z-v)/length,2.3,sign*(u-x)/length],
      [Math.abs(x-u)+105,54,Math.abs(z-v)+105])
  }
  function hotspot(b){
    frameObject(new T.Vector3(b.x,b.height*.56,b.center),[.44,.83,1],[b.w+190,b.height+115,b.d+155])
  }
  function focusPoint(position){
    if(!position)return
    const target=new T.Vector3(position.x,position.y,position.z)
    frameObject(target,[.37,.56,1],[36,42,36])
  }
  function zoom(factor){
    flight=null
    camera.position.sub(controls.target).divideScalar(factor).add(controls.target)
  }
  // 透明层、定位圈和悬浮标签不参与实体拾取。
  const ray=new T.Raycaster(),ground=new T.Plane(new T.Vector3(0,1,0),-1.7)
  const point=new T.Vector3(),nearest=new T.Vector3(),pickMap=new WeakMap()
  const segments=streets.map(pair=>new T.Line3(...pair.map(([x,z])=>new T.Vector3(x,1.7,z))))
  for(const {b,shell,decks,machines} of blocks){
    shell.traverse(o=>{if(o.isMesh)pickMap.set(o,{b})})
    decks.forEach((deck,i)=>deck.traverse(o=>{
      if(!o.isMesh)return
      o.material.fog=false
      pickMap.set(o,{b,floor:i+1})
    }))
    for(const {dev,unit} of machines)unit.traverse(o=>{if(o.isMesh)pickMap.set(o,{b,floor:dev.floor,dev})})
  }
  function pick(e){
    const rect=canvas.getBoundingClientRect()
    ray.setFromCamera(new T.Vector2((e.clientX-rect.left)/width*2-1,1-(e.clientY-rect.top)/height*2),camera)
    const visible=[]
    if(state.layers.buildings)for(const m of blocks){
      m.root.traverseVisible(obj=>{
        if(obj.isMesh&&(!state.floor||pickMap.get(obj)?.floor===state.floor))visible.push(obj)
      })
    }
    const hit=ray.intersectObjects(visible,false)[0]
    if(hit)return pickMap.get(hit.object)
    if(state.selected||!state.layers.roads||!selectRoad||!ray.ray.intersectPlane(ground,point))return
    let min=roadWidth/2+3,road=-1
    segments.forEach((path,i)=>{
      const distance=path.closestPointToPoint(point,true,nearest).distanceTo(point)
      if(distance<min){min=distance;road=i}
    })
    if(road>=0)return {road}
  }
  function highlight(hit){
    const prev=hovered?.b?.id
    hovered=hit
    canvas.style.cursor=hit?'pointer':''
    if(hit?.b?.id!==prev)hover?.(hit?.b?.id||'')
  }
  let pointer
  canvas.addEventListener('pointermove',e=>{if(!e.buttons&&e.pointerType!=='touch')pointer=e})
  canvas.addEventListener('pointerleave',()=>{pointer=null;highlight()})
  canvas.addEventListener('pointerdown',e=>{pointer=null;down=[e.clientX,e.clientY]})
  canvas.addEventListener('click',e=>{
    if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>5)return
    down=null
    const hit=pick(e)
    highlight()
    if(!hit)return
    if(hit.road!=null)selectRoad(hit.road)
    else if(state.selected!==hit.b.id)select(hit.b)
    else if(hit.dev&&state.layers.devices){
      if(!state.floor)selectFloor(hit.floor)
      inspect(hit.dev)
    }else if(hit.floor)selectFloor(hit.floor)
  })
  controls.addEventListener('start',()=>{flight=null;highlight();cancelFlight()})
  resize();home(true)
  const observer=new ResizeObserver(resize);observer.observe(host)
  const pos=new T.Vector3(),white=new T.Color('#ffffff')
  const occupied=[]
  function project(id,x,y,z,deck){
    const label=host.querySelector('[data-mark="'+id+'"]')
    if(!label)return
    pos.set(x,y,z).project(camera)
    if(deck){
      // 取投影后最右侧的楼层边角，旋转时标记始终位于楼板外侧。
      for(const dx of [-.5,.5])for(const dz of [-.5,.5]){
        point.set(x+deck.w*dx,y,z+deck.d*dz).project(camera)
        if(point.x>pos.x)pos.copy(point)
      }
    }
    label.hidden=pos.z>1||pos.z< -1||Math.abs(pos.x)>1.06||Math.abs(pos.y)>1.08
    if(label.hidden)return
    const px=Math.round((1+pos.x)*width/2)
    let py=Math.round((1-pos.y)*height/2)
    const half=(label.offsetWidth||86)/2
    const step=compact?28:36
    if(deck){
      const {right,bottom}=padding()
      const extra=Math.min(compact?9:22,width-right-px-half*2-8)
      py=Math.min(py,height-bottom-22)
      for(const used of occupied)py=Math.min(py,used.y-step)
      label.style.setProperty('--leader',Math.max(0,extra)+'px')
      label.style.transform='translate('+(px+extra)+'px,'+py+'px) translateY(-50%)'
    }else{
      py-=14
      for(let i=0;i<8&&occupied.some(p=>Math.abs(p.x-px)<p.half+half+3&&Math.abs(p.y-py)<step);i++)py-=step
      label.style.transform='translate('+px+'px,'+Math.max(34,py)+'px) translate(-50%,-100%)'
    }
    occupied.push({x:px,y:py,half})
  }
  function dim(deck,inactive){
    if(!!deck.userData.dim===inactive)return
    deck.userData.dim=inactive
    for(const obj of deck.children){
      if(!obj.isMesh)continue
      obj.material.transparent=inactive
      obj.material.depthWrite=!inactive
      obj.material.opacity=inactive?.045:1
      obj.material.color.set(inactive?'#4294c8':'#ffffff')
      obj.material.needsUpdate=true
    }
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
    shift()
    controls.autoRotate=state.camera==='orbit'&&!flight
    controls.update(dt);camera.updateMatrixWorld()
    if(pointer){highlight(pick(pointer));pointer=null}
    const inside=!!state.selected
    terrain.visible=!inside
    context.visible=state.layers.buildings
    roads.visible=state.layers.roads;pipes.visible=state.layers.pipes
    if(!inside)move(time)
    updateWeather(state.day,inside?'晴天':state.weather,state.motion?dt:0)
    fx.stage.visible=inside
    if(inside){
      scene.fog.color.set(state.day?0x224361:0x071a32)
      scene.fog.density=.00175
    }
    fx.clear()
    occupied.length=0
    const drawRoad=!inside&&state.layers.roads
    fx.roads(drawRoad&&streets[state.road],drawRoad&&streets[hovered?.road])
    if(drawRoad&&streets[state.road]){
      const [[x,z],[u,v]]=streets[state.road]
      project('road-'+state.road,(x+u)/2,6,(z+v)/2)
    }
    for(const m of blocks){
      const {b}=m,selected=state.selected===b.id
      m.root.visible=state.layers.buildings&&(!state.selected||selected)
      m.open=state.motion?T.MathUtils.damp(m.open||0,+selected,5,dt):+selected
      if(!m.root.visible)continue
      m.shell.visible=!selected
      m.interior.visible=selected
      if(!selected){
        const color=state.color(b)
        const hot=state.hotspot===b.id
        const over=state.highlight===b.id||hovered?.b?.id===b.id
        m.accent.color.set(over?'#f1ffff':color)
        for(const c of m.shell.children){
          if(!c.isInstancedMesh||c.material.isMeshBasicMaterial)continue
          c.material.color.set(color).lerp(white,over?.86:.32)
          c.material.emissive.set(over?'#227198':hot?'#125069':'#000000')
        }
        if(over)fx.outline(b,3.9)
        if(hot)fx.beacon(b.x,4,b.center,Math.hypot(b.w,b.d)*.62,color,time)
        project(b.id,b.x,m.top+8,b.center)
        continue
      }
      fx.stage.position.set(b.x,-3,b.center)
      m.decks.forEach((deck,i)=>{
        const inactive=!!state.floor&&state.floor!==i+1
        deck.position.y=i*(level+(rise-level)*m.open)
        deck.visible=!inactive||!state.activeDevice
        dim(deck,inactive)
        if(!state.floor)project('floor-'+(i+1),b.x,deck.position.y+3,b.center,b)
        if(i+1===(state.floor||hovered?.floor))fx.outline(b,deck.position.y+2)
      })
      for(const {dev,deck,unit} of m.machines){
        unit.visible=state.layers.devices&&(!state.floor||state.floor===dev.floor)
        if(!unit.visible)continue
        const x=b.x+dev.x,z=b.center+dev.z
        if(dev.id===(state.activeDevice||hovered?.dev?.id)){
          fx.beacon(x,deck.position.y+3.41,z,dev.name==='新风机组'?12.8:9,statuses[dev.state],time)
        }
        if(state.floor)project(dev.id,x,deck.position.y+unit.userData.height,z)
      }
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
  return {home,focus,zoom,resize,destroy,viewpoint,pan,floor,device,road,hotspot,focusPoint}
}
