import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { model,landscape,rise,level,statuses,createPedestrian } from './models.js'
import { roadWidth } from './campus-data.js'
import { humanScale } from './nanshan/grounds.js'
import { anchor, campusFrame, viewpoints, facades } from './nanshan/views.js'
import { point as surveyed, unit } from './nanshan/buildings.js'
import { sitePicker, buildingLabel, roofLabels } from './nanshan/picking.js'
import { district } from './district.js'
import { roadSurface, sidewalkWalkways } from './site-plan.js'
import { postcards } from './postcards.js'
import { createWayfinding } from './navigation/scene-wayfinding.js'
import { createGround } from './roam/ground.js'
import { createRoamer } from './roam/controller.js'
import { studentsOnCampus } from './roam/classmates.js'
import { walkingVisibility } from './roam/visibility.js'
import { createWalkMaterials } from './roam/materials.js'
import { detailedPlants } from './roam/planting.js'
import { signPlan, wayfindingSigns } from './roam/signs.js'

const sidewalkTurnRadius=.8

// 选取彼此分散的主路段，避免将行人与管线动画铺满每一条道路。
export function planTraffic(streets,{pedestrians=3,pipePulses=3,walkways=sidewalkWalkways(streets)}={}) {
  const long=streets
    .map((edge,index)=>({edge,index,length:Math.hypot(edge[1][0]-edge[0][0],edge[1][1]-edge[0][1])}))
    .filter(path=>path.length>=(walkways.some(w=>w.width<roadWidth)?75:125))
    .map(path=>({...path,walkway:walkways.filter(w=>w.index===path.index)
      .sort((a,b)=>(b.end-b.start)-(a.end-a.start))[0]}))
    .sort((a,b)=>b.length-a.length)
  const selected=[]
  const choose=path=>{
    if(selected.some(p=>p.index===path.index))return
    const [[x,z],[u,v]]=path.edge
    const mx=(x+u)/2,mz=(z+v)/2
    if(selected.every(other=>{
      const [[a,b],[c,d]]=other.edge
      return Math.hypot((a+c)/2-mx,(b+d)/2-mz)>225
    }))selected.push(path)
  }
  for(const path of long.filter(p=>p.walkway)){
    if(selected.length>=pedestrians)break
    choose(path)
  }
  const walking=new Set(selected.map(p=>p.index))
  for(const path of long){
    if(selected.length>=Math.max(pedestrians,pipePulses))break
    choose(path)
  }
  return selected.map((path,index)=>({...path,pedestrian:walking.has(path.index),pulse:index<pipePulses}))
}

// 在同一侧人行道内绕两个半圆转身，弧长决定位置和朝向。
export function walkOnSidewalk(way,travel) {
  const radius=sidewalkTurnRadius, lo=way.start+radius, hi=way.end-radius
  const straight=hi-lo, half=straight+Math.PI*radius, cycle=2*half
  const lap=Math.floor(travel/cycle), d=travel-lap*cycle
  let s,t,turn
  if(d<straight){
    s=lo+d;t=way.offset-radius;turn=0
  }else if(d<half){
    turn=(d-straight)/radius
    s=hi+radius*Math.sin(turn);t=way.offset-radius*Math.cos(turn)
  }else if(d<half+straight){
    s=hi-(d-half);t=way.offset+radius;turn=Math.PI
  }else{
    const arc=(d-half-straight)/radius
    s=lo-radius*Math.sin(arc);t=way.offset+radius*Math.cos(arc);turn=Math.PI+arc
  }
  const [x,z]=way.point(s,t)
  return {x,y:way.y,z,heading:way.angle-turn-lap*2*Math.PI}
}

// 只保留少量漫步人物和设备管线脉冲，不生成重复巡回车辆。
export function traffic(roads,pipes,streets,kit,walkways=sidewalkWalkways(streets),size=1) {
  const actors=[]
  for(const [i,path] of planTraffic(streets,{walkways}).entries()){
    const {edge,index,length,pedestrian,pulse,walkway}=path
    const [[x,z],[u,v]]=edge
    const angle=-Math.atan2(v-z,u-x)
    if(pedestrian){
      const {root,walk}=createPedestrian(i,kit,size)
      root.name='校园行人'
      const speed=[4.5,4.85,4.65][i]*size
      const cycle=2*(walkway.end-walkway.start-2*sidewalkTurnRadius)+2*Math.PI*sidewalkTurnRadius
      // 第三位从转身前开始，便于连续帧检查转向和支撑脚。
      const start=i===2 ? walkway.end-walkway.start-2*sidewalkTurnRadius-.2 : cycle*(.13+i*.23)
      const dx=(u-x)/length,dz=(v-z)/length
      const gait={travel:0,sample:d=>walkOnSidewalk(walkway,d)}
      root.userData.roadDirection=new T.Vector3(dx,0,dz)
      root.userData.sidewalkOutward=[-dz*walkway.side,0,dx*walkway.side]
      roads.add(root)
      actors.push(time=>{
        gait.travel=start+time*speed
        const p=gait.sample(gait.travel)
        root.position.set(p.x,p.y,p.z)
        root.rotation.y=p.heading
        walk(time,speed,gait)
      })
    }
    if(pulse){
      const signal=new T.Mesh(new T.BoxGeometry(8,.6,1.7),new T.MeshBasicMaterial({color:'#dbfbff'}))
      pipes.add(signal)
      signal.rotation.y=angle
      actors.push(time=>{
        const t=(time*23/length+index*.35)%1
        signal.position.set(x+(u-x)*t,2.6,z+(v-z)*t)
      })
    }
  }
  return t=>actors.forEach(move=>move(t))
}

// 按照用户选项渲染天气与光照，雨粒子使用一份动态顶点缓存。
function atmosphere(scene,real) {
  const sky=new T.HemisphereLight(0xcdeaff,0x6d80ac),sun=new T.DirectionalLight(0xfff2d0)
  sun.target.position.set(570,0,430)
  // 南山正门朝东北，晨光从东侧斜入，两翼、檐口和架空层都能保留明暗关系。
  sun.position.copy(sun.target.position).add(real?new T.Vector3(649,660,91):new T.Vector3(-450,620,350))
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-765,right:765,top:690,bottom:-690,near:8,far:1670})
  if(real)Object.assign(sun.shadow.camera,{left:-560,right:560,top:524,bottom:-524})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.normalBias=real ? .19 : .52
  sun.shadow.bias=-.00028
  scene.add(sky,sun,sun.target)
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
  const direction=sun.position.clone().sub(sun.target.position)
  const fullShadow={left:sun.shadow.camera.left,right:sun.shadow.camera.right,top:sun.shadow.camera.top,bottom:sun.shadow.camera.bottom}
  let previous=null
  // 近地时把同一张阴影贴图集中在脚下街区，离开该街区才重算，回到鸟瞰立即恢复全校取景。
  function settle(camera){
    if(!real)return false
    const x=camera?Math.round(camera.position.x/52)*52:570
    const z=camera?Math.round(camera.position.z/52)*52:430
    const key=camera?x+','+z:null
    if(previous===key)return false
    previous=key
    sun.target.position.set(x,0,z)
    sun.position.copy(sun.target.position).add(direction)
    Object.assign(sun.shadow.camera,camera?{left:-78,right:78,top:78,bottom:-78}:fullShadow)
    sun.shadow.normalBias=camera?.037:.19
    sun.shadow.bias=camera?-.000026:-.00028
    sun.shadow.camera.updateProjectionMatrix()
    return true
  }
  function weatherLight(day,weather,dt){
    shower.visible=weather==='雨天'
    sky.intensity=day?1.9:1.22; sun.intensity=day?2.1:.76
    if(real && day){
      const cloudy=weather!=='晴天'
      sky.intensity=cloudy?2.36:1.86
      sun.intensity=cloudy?1.14:2.64
      sun.color.set(cloudy?0xf8f6e9:0xffe7c4)
    }else if(real)sun.color.set(0xfff2d0)
    sky.color.set(day?0xe6f6ff:0x85baff)
    scene.fog.color.set(day?0xcee8ee:0x0a1c39)
    scene.background=scene.fog.color
    scene.fog.density=weather==='雾天'?.00055:shower.visible?.00032:day?(real?.00018:.000127):.000146
    if(shower.visible) {
      for(let i=1;i<data.length;i+=6){
        data[i]=(data[i]+720-dt*420)%720;data[i+3]=data[i]-13
      }
      attr.needsUpdate=true
    }
  }
  weatherLight.settle=settle
  weatherLight.sunDirection=direction
  return weatherLight
}

// 轮廓、定位环和道路高亮独立于业务模型，无需进入射线拾取列表。
function effects(scene,campus){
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
    frame.position.set(b.x,y,b.center??b.z)
    frame.rotation.y=b.angle ? -b.angle*Math.PI/180 : 0
    for(const line of frame.children){
      const {side,edge,haze}=line.userData
      const thick=(haze?3.6:1.05)*(b.kind ? .34 : 1)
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
    if(campus.wings)strip.scale.z=campus.roadInfo[campus.streets.indexOf(segment)].width/roadWidth
  }
  return {
    stage,outline,beacon,
    clear(){marker.visible=frame.visible=false},
    roads(chosen,hovered){route(way,chosen);route(preview,hovered===chosen?null:hovered)}
  }
}

// 一张渐变贴图同时表现暖色灯头与路面的光斑，避免每盏灯都参与实时光照。
function streetLights(parent,lamps,scale=1){
  if(!lamps?.length)return null
  const root=new T.Group(),size=64,rgba=new Uint8Array(size*size*4)
  for(let i=0;i<size*size;i++){
    const r=Math.hypot(i%size-31.5,Math.floor(i/size)-31.5)/32
    const falloff=Math.max(0,1-r)
    rgba.set([255,186,98,Math.round(255*falloff**2)],4*i)
  }
  const map=new T.DataTexture(rgba,size,size)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  const glow={map,transparent:true,blending:T.AdditiveBlending,depthWrite:false}
  const floor=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({...glow,opacity:.34}),lamps.length)
  const matrix=new T.Matrix4(),bulbs=[]
  lamps.forEach(([x,z],i)=>{
    floor.setMatrixAt(i,matrix.makeScale(29*scale,1,29*scale).setPosition(x,2.05,z))
    bulbs.push(x,1.86+17.23*scale,z)
  })
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(bulbs,3))
  const halo=new T.PointsMaterial({...glow,size:27,opacity:.85})
  root.add(floor,new T.Points(geometry,halo))
  parent.add(root)
  return (day,dist)=>{
    root.visible=!day
    const far=T.MathUtils.smoothstep(dist,45,480)
    halo.size=(6+21*far)*scale
    halo.opacity=.42+.43*far
  }
}

export function createScene(host,state,select,cancelFlight,campus,inspect,selectFloor,{selectRoad,selectSite,hover,kit,streetsIndex=[],publishView}={}) {
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'})
  // 日景只在地物图层变化时更新一次阴影。行人使用自己的动态接触阴影。
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  renderer.shadowMap.autoUpdate=false
  let shadowLayers
  const canvas=renderer.domElement
  host.append(canvas)
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(39,1,2,10100)
  const controls=new OrbitControls(camera,canvas)
  controls.minPolarAngle=.15;controls.maxPolarAngle=1.38
  controls.minDistance=24;controls.maxDistance=5100;controls.autoRotateSpeed=.85
  const {buildings,streets}=campus
  const real=!!campus.wings
  const personSize=real?humanScale:1
  if(real){
    controls.minDistance=4.2
    controls.minPolarAngle=.022
  }
  const terrain=new T.Group()
  scene.add(terrain)
  const site=landscape(terrain,campus,kit)
  const {roads,pipes,context,lamps,walkways}=site,updateWeather=atmosphere(scene,real)
  const illumination=streetLights(roads,lamps,real ? .29 : 1)
  terrain.traverse(obj=>{
    if(!obj.isMesh || !obj.material.isMeshLambertMaterial)return
    obj.castShadow=(obj.isInstancedMesh&&!obj.material.polygonOffset)||obj.name==='山坡'
    obj.receiveShadow=!obj.material.alphaTest
  })
  const city=district(campus,kit)
  terrain.add(city.root)
  const move=traffic(roads,pipes,streets,kit,walkways,personSize)
  const pipeBody=pipes.children.find(p=>p.isInstancedMesh)
  const pipeShape=pipeBody?.geometry.attributes.position
  if(pipeBody)pipeBody.material.transparent=true
  const pipeZ=pipeShape && Array.from({length:pipeShape.count},(_,i)=>pipeShape.getZ(i))
  let previousWidth
  const blocks=buildings.map(b=>model(b,scene,kit))
  for(const {shell} of blocks)shell.traverse(o=>{if(o.isInstancedMesh)o.castShadow=true})
  const fx=effects(scene,campus)
  const center=real?new T.Vector3(619,10,374):new T.Vector3(570,24,455)
  const walkers=roads.children.filter(o=>o.name==='校园行人')
  const walker=walkers.at(-1)
  const classmates=studentsOnCampus(campus,roads,kit,walkers,walkways,walkOnSidewalk)
  let roaming,savedView,walkingSurface,visibility,materials,plants,signs
  const signLocations=signPlan(campus)
  const orient=publishView&&createWayfinding(streetsIndex,publishView)
  const walkTarget=new T.Vector3(),walkOffset=new T.Vector3()
  let flight,frame,last=0,time=0,down,width,height,compact,hovered
  let panelWidth, sheetWidth, reframe
  const poi=campus.sites.filter(site=>!site.wing&&!buildings.some(b=>b.id===site.id))
  // 场地中心与步行路线的停靠点分开，点选标记时对准地物。
  function location(site){
    if(real)return anchor(campus,site.id)
    if(site.id==='field')return [campus.track[0],4,campus.track[1]]
    return [site.x,site.id==='gate'?37:5,site.z]
  }

  function padding(){
    const left=compact||state.folded||state.detail?0:panelWidth+20
    const right=state.detail&&!compact?sheetWidth+20:0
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
    const changed=width!==host.clientWidth||height!==host.clientHeight
    width=Math.max(1,host.clientWidth);height=Math.max(1,host.clientHeight);compact=width<=760
    // 右侧详情按需挂载，使用同一对 CSS 变量的已解析宽度，兼容 clamp()。
    const styles=getComputedStyle(host)
    panelWidth=parseFloat(styles.scrollPaddingLeft)||292
    sheetWidth=parseFloat(styles.scrollPaddingRight)||340
    // 竖屏按可见横向宽度调整视角，给校园全景与周边鸟瞰保留不同的取景距离。
    const available=compact?width:width-panelWidth-20
    camera.fov=roaming?(compact?71:62):T.MathUtils.clamp(T.MathUtils.radToDeg(2*Math.atan(.41*height/Math.max(1,available))),39,82)
    camera.aspect=width/height
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.6))
    renderer.setSize(width,height)
    if(roaming)return
    shift()
    // 旋转屏幕时用新视口重新构图，手动平移和旋转过的视角不重置。
    if(real&&changed&&state.camera!=='orbit')reframe?.()
  }
  // 保留鸟瞰镜头。行走期间完全关闭轨道控制与拾取，退出后还原原有焦点和图层。
  function startWalk(look,publish,mode){
    if(roaming)return roaming
    walkingSurface??=createGround(campus,{...site,furniture:!!kit,signs:signLocations})
    visibility??=walkingVisibility(terrain)
    if(real){
      materials??=createWalkMaterials(scene,terrain,site)
      if(kit)plants??=detailedPlants(scene,terrain,site.trees)
    }
    const next=createRoamer({campus,roads:streetsIndex,ground:walkingSurface,camera,canvas,scene,renderer,sun:updateWeather.sunDirection,look,publish,mode,street:state.street,crowd:classmates})
    savedView={eye:camera.position.clone(),target:controls.target.clone(),near:camera.near,far:camera.far,reframe}
    flight=reframe=down=pointer=null
    highlight()
    if(signLocations.length){
      signs??=wayfindingSigns(scene,walkingSurface,signLocations,kit&&campus)
      signs.visible=true
    }
    roaming=next
    controls.autoRotate=false
    controls.enabled=false
    camera.clearViewOffset()
    camera.near=walkingSurface.scale*.082
    camera.far=real?585:1940
    resize()
    fx.clear()
    fx.stage.visible=false
    for(const model of blocks){
      model.root.visible=true
      model.shell.visible=true
      model.interior.visible=false
    }
    return roaming
  }
  function endWalk(){
    if(!roaming)return
    roaming.dispose()
    roaming=null
    controls.enabled=true
    camera.position.copy(savedView.eye)
    controls.target.copy(savedView.target)
    camera.near=savedView.near
    camera.far=savedView.far
    visibility.restore()
    materials?.restore()
    plants?.hide()
    if(signs)signs.visible=false
    if(updateWeather.settle(null))shadowLayers=undefined
    reframe=savedView.reframe
    savedView=null
    resize()
    controls.update()
  }
  function renderWalk(dt){
    roaming.update(dt,state.motion,state.day,state.weather)
    terrain.visible=context.visible=roads.visible=city.root.visible=true
    pipes.visible=false
    city.daylight(state.day)
    kit?.daylight(state.day)
    illumination?.(state.day,8)
    renderer.shadowMap.needsUpdate=updateWeather.settle(camera)||shadowLayers!==3
    if(renderer.shadowMap.needsUpdate)visibility.restore()
    else visibility.update(camera)
    kit?.update(camera,height,renderer.shadowMap.needsUpdate)
    shadowLayers=3
    updateWeather(state.day,state.weather,state.motion?dt:0)
    scene.fog.density=(state.weather==='雾天'?.0095:state.weather==='雨天'?.005:state.day?.0036:.0043)*(real?1:.31)
    materials?.update(camera,state.day,state.weather)
    plants?.update(camera)
    classmates.update(camera,time,state.motion?dt:0,true,state.player,state.day,roaming?.getPosition?.())
    renderer.render(scene,camera)
  }
  function fly(target,eye,instant=false){
    reframe=null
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
    const radius=Math.min(length,controls.maxDistance)
    fly(target,target.clone().add(depth.setLength(radius)),instant)
    if(real)reframe=()=>frameObject(target,direction,size,true)
    return radius
  }
  let homeRadius
  // 南山呈折角形，按实际投影极值求镜头位置，不把西南角空白包围盒算进景深。
  function frameSite(instant,vertical=false){
    const {left,right}=padding()
    const usableW=Math.max(160,width-left-right-(compact?30:91))
    const usableH=Math.max(150,height-(compact?168:181))
    const depth=new T.Vector3(...(vertical?[0,1,.023]:compact?[.1,2,1]:[-.62,1.13,1])).normalize()
    const across=new T.Vector3().crossVectors(camera.up,depth).normalize()
    const upward=new T.Vector3().crossVectors(depth,across)
    const focal=height/Math.tan(T.MathUtils.degToRad(camera.fov/2))
    const coords=campusFrame(campus).map(p=>new T.Vector3(...p).sub(center))
    const target=center.clone()
    function fit(axis,span){
      const edge=side=>Math.max(...coords.map(v=>v.dot(depth)+side*v.dot(axis)*focal/span))
      const a=edge(1),b=edge(-1)
      target.addScaledVector(axis,(a-b)*span/(2*focal))
      return (a+b)/2
    }
    homeRadius=Math.max(fit(across,usableW),fit(upward,usableH))
    // 画面下沿留出工具条高度，文澜书院最南侧的19幢仍能点选。
    target.addScaledVector(upward,-(compact?24:29)*homeRadius/focal)
    fly(target,target.clone().addScaledVector(depth,homeRadius),instant)
    reframe=()=>frameSite(true,vertical)
  }
  function home(instant=false){
    if(real)return frameSite(instant)
    homeRadius=frameObject(center,[.47,.95,1],[803,152,676],instant)
  }
  // 宽度定义在主体所在的竖直平面，近处门楼不会被镜头推到画框以外。
  function siteView(preset,instant=false){
    const {left,right,bottom}=padding()
    const [u,h,v]=preset.at,[x,z]=surveyed(u,v)
    const target=new T.Vector3(x,h*unit,z)
    const aspect=Math.max(.52,(width-left-right)/Math.max(150,height-bottom))
    const focal=height/Math.tan(T.MathUtils.degToRad(camera.fov/2))/2
    const span=Math.max(.61,1/aspect)*preset.width*unit
    const radius=focal*span/Math.max(150,height-bottom)
    fly(target,target.clone().add(new T.Vector3(...preset.direction).setLength(radius)),instant)
    reframe=()=>siteView(preset,true)
  }
  // 预设视角不改变当前选择，建筑剖面使用近距离视角。
  function viewpoint(name){
    if(name==='postcard'){
      const [at,eye,span]=postcards[campus.key]
      const target=new T.Vector3(...at),direction=new T.Vector3(...eye).sub(target)
      const {left,right}=padding()
      const focal=height/Math.tan(T.MathUtils.degToRad(camera.fov/2))/2
      const length=span*focal/Math.min(height*1.7,Math.max(150,width-left-right))
      return fly(target,target.clone().add(direction.setLength(length)))
    }
    if(real && viewpoints[name])return siteView(viewpoints[name])
    if(real && name==='top' && !state.detail)return frameSite(false,true)
    if(name==='district')return frameObject(center,[.21,1.13,1],[1700,145,1450])
    if(name==='clock'){
      const b=buildings.find(item=>item.id==='library')
      return frameObject(new T.Vector3(b.x,63,b.center),[.53,.53,1],[b.w+82,154,b.d+68])
    }
    if(name==='neighborhood'&&campus.key==='nanshan'){
      return fly(new T.Vector3(972,8,873),new T.Vector3(1004,57,974))
    }
    if(name==='walker'&&walker){
      // 镜头沿道路轴线移动，不随转身摆动。位置和人物姿势取自同一帧。
      const axis=walker.userData.roadDirection
      const sign=Math.abs(axis.z)>Math.abs(axis.x)?Math.sign(axis.z):Math.sign(axis.x)
      walkOffset.copy(axis).multiplyScalar(sign*28)
      walkOffset.x+=axis.z*6
      walkOffset.z-=axis.x*6
      walkOffset.y=8
      walkOffset.multiplyScalar(personSize)
      walkTarget.copy(walker.position)
      walkTarget.y+=4*personSize
      fly(walkTarget.clone(),walkTarget.clone().add(walkOffset))
      return
    }
    const target=controls.target.clone()
    const eye={top:[0,1,.16],east:[1,.71,.08],south:[0,.48,1],west:[-1,.68,.22]}[name]
    if(eye)fly(target,target.clone().add(new T.Vector3(...eye).setLength(controls.getDistance())))
  }
  // 保留当前焦点、仰角和缩放，只把镜头旋回朝北。
  function north(){
    const target=controls.target.clone()
    const eye=camera.position.clone().sub(target)
    eye.set(0,eye.y,Math.hypot(eye.x,eye.z))
    fly(target,eye.add(target))
  }
  function street(road){
    const [x,z]=road.at
    const target=new T.Vector3(x,roadSurface,z)
    fly(target,target.clone().add(new T.Vector3(0,1,.53).setLength(compact?254:330)))
  }
  function pan(enabled){
    controls.mouseButtons.LEFT=enabled?T.MOUSE.PAN:T.MOUSE.ROTATE
    controls.mouseButtons.RIGHT=enabled?T.MOUSE.ROTATE:T.MOUSE.PAN
    controls.touches.ONE=enabled?T.TOUCH.PAN:T.TOUCH.ROTATE
    controls.screenSpacePanning=false
  }
  function focus(b){
    const h=(b.floors-1)*rise+24
    const {w,d}=b.section??b
    frameObject(new T.Vector3(b.x,h*.5,b.center),[.36,.39,1],[w+10,h,d+8])
  }
  function exterior(b){
    if(real && facades[b.id])siteView(facades[b.id])
  }
  function floor(b,n){
    if(!n)return focus(b)
    const {w,d}=b.section??b
    frameObject(new T.Vector3(b.x,(n-1)*rise+10,b.center),[.21,1,.86],[w+16,28,d+16])
  }
  function device(b,dev){
    const machine=blocks.find(m=>m.b.id===b.id)?.machines.find(m=>m.dev.id===dev.id)
    if(!machine)return
    const h=machine.unit.userData.height
    const target=new T.Vector3(b.x+machine.unit.position.x,(dev.floor-1)*rise+(h+3)/2,b.center+machine.unit.position.z)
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
  function focusPoint(position,site){
    if(!position)return
    if(real && site){
      if(site.wing) {
        const {x,z,w,h,d,angle}=site.wing
        const a=angle*Math.PI/180
        const facing=[.28*Math.cos(a)-Math.sin(a),.84,Math.cos(a)+.28*Math.sin(a)]
        return frameObject(new T.Vector3(x,h*.51+1.5,z),facing,[w+10,h+10,d+15])
      }
      const preset=viewpoints[site.id==='gate'?'entrance':site.id]
      if(preset)return siteView(preset)
    }
    const target=site?new T.Vector3(...location(site)):new T.Vector3(position.x,position.y,position.z)
    frameObject(target,[.37,1.3,1],site?.id==='field'?[campus.track[2]+42,32,campus.track[3]+42]:[190,88,175])
  }
  function zoom(factor){
    flight=null
    reframe=null
    camera.position.sub(controls.target).divideScalar(factor).add(controls.target)
  }
  // 透明层、定位圈和悬浮标签不参与实体拾取。
  const ray=new T.Raycaster(),ground=new T.Plane(new T.Vector3(0,1,0),-roadSurface)
  const pickSite=real && selectSite && sitePicker(campus)
  const roofPositions=real && roofLabels(campus)
  const point=new T.Vector3(),nearest=new T.Vector3(),pickMap=new WeakMap()
  const segments=streets.map(pair=>new T.Line3(...pair.map(([x,z])=>new T.Vector3(x,roadSurface,z))))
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
    if(pickSite && !state.selected && state.layers.buildings) {
      const site=pickSite(ray.ray,hit?.distance)
      if(site)return {site}
    }
    if(hit)return pickMap.get(hit.object)
    if(state.selected||!state.layers.roads||!selectRoad||!ray.ray.intersectPlane(ground,point))return
    let min=roadWidth/2+3,road=-1
    segments.forEach((path,i)=>{
      const distance=path.closestPointToPoint(point,true,nearest).distanceTo(point)
      if(distance<min&&(!real||distance<campus.roadInfo[i].width/2+1.25)){min=distance;road=i}
    })
    if(road>=0)return {road}
  }
  function highlight(hit){
    const prev=hovered?.b?.id || hovered?.site?.id
    hovered=hit
    canvas.style.cursor=hit?'pointer':''
    const current=hit?.b?.id || hit?.site?.id
    if(current!==prev)hover?.(current||'')
  }
  let pointer
  canvas.addEventListener('pointermove',e=>{if(!roaming&&!e.buttons&&e.pointerType!=='touch')pointer=e})
  canvas.addEventListener('pointerleave',()=>{pointer=null;highlight()})
  canvas.addEventListener('pointerdown',e=>{if(!roaming){pointer=null;down=[e.clientX,e.clientY]}})
  canvas.addEventListener('click',e=>{
    if(roaming||!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>5)return
    down=null
    const hit=pick(e)
    highlight()
    if(!hit)return
    if(hit.road!=null)selectRoad(hit.road)
    else if(hit.site)selectSite(hit.site.id)
    else if(state.selected!==hit.b.id)select(hit.b)
    else if(hit.dev&&state.layers.devices)inspect(hit.dev)
    else if(hit.floor)selectFloor(hit.floor)
  })
  controls.addEventListener('start',()=>{flight=null;reframe=null;highlight();cancelFlight()})
  resize();home(true)
  const observer=new ResizeObserver(resize);observer.observe(host)
  const pos=new T.Vector3(),white=new T.Color('#ffffff')
  const occupied=[]
  let overview=false,topOfCampus,westEdge,eastEdge
  function project(id,x,y,z,deck,building=false){
    const label=host.querySelector('[data-mark="'+id+'"]')
    if(!label)return
    if(real && !state.detail && controls.getDistance()<281 && (building||label.classList.contains('map-poi'))){
      label.hidden=true
      return
    }
    pos.set(x,y,z).project(camera)
    if(building&&overview){
      topOfCampus=Math.min(topOfCampus,(1-pos.y)*height/2)
      westEdge=Math.min(westEdge,(1+pos.x)*width/2)
      eastEdge=Math.max(eastEdge,(1+pos.x)*width/2)
      label.hidden=true
      return
    }
    if(deck){
      // 取投影后最右侧的楼层边角，旋转时标记始终位于楼板外侧。
      for(const dx of [-.5,.5])for(const dz of [-.5,.5]){
        point.set(x+deck.w*dx,y,z+deck.d*dz).project(camera)
        if(point.x>pos.x)pos.copy(point)
      }
    }
    label.hidden=pos.z>1||pos.z< -1||Math.abs(pos.x)>1.06||Math.abs(pos.y)>1.08
    if(label.hidden)return
    let px=Math.round((1+pos.x)*width/2)
    let py=Math.round((1-pos.y)*height/2)
    let half=(label.offsetWidth||86)/2
    const step=Math.max(compact?28:36,label.offsetHeight+5)
    if(deck){
      const {right,bottom}=padding()
      const extra=Math.min(compact?9:22,width-right-px-half*2-8)
      py=Math.min(py,height-bottom-22)
      for(const used of occupied)py=Math.min(py,used.y-step)
      label.style.setProperty('--leader',Math.max(0,extra)+'px')
      label.style.transform='translate('+(px+extra)+'px,'+py+'px) translateY(-50%)'
    }else if(building){
      // 南山楼群密集，先用短引线错开楼名，仍无空间再改用状态点。
      if(!label.classList.contains('compact-pin'))label.fullWidth=half
      half=label.fullWidth||half
      const {left,right}=padding()
      const anchor=py
      const fits=y=>y>step&&px-half>left+3&&px+half<width-right-3&&
        !occupied.some(p=>Math.abs(p.x-px)<p.half+half+5&&Math.abs(p.y-y)<step)
      const anchorX=px
      const spot=real && buildingLabel(px,py,half,step,occupied,{left,right,width,height,compact})
      const candidate=real ? spot?.y : [anchor-12,anchor-12-step].find(fits)
      if(spot)px=spot.x
      const small=candidate===undefined
      label.classList.toggle('compact-pin',small)
      if(small)half=8
      py=small?[anchor-3,anchor-3-step,anchor-3-2*step].find(fits):candidate
      if(py===undefined){label.hidden=true;return}
      label.style.setProperty('--leader',Math.hypot(anchor-py,px-anchorX)+'px')
      if(real)label.style.setProperty('--tilt',Math.atan2(px-anchorX,anchor-py)+'rad')
      label.style.transform='translate('+px+'px,'+py+'px) translate(-50%,-100%)'
    }else{
      py-=14
      const overlaps=y=>occupied.some(p=>Math.abs(p.x-px)<p.half+half+3&&Math.abs(p.y-y)<step)
      if(label.classList.contains('map-poi')){
        const {left,right}=padding()
        // 景点标签优先贴近锚点。空间不足则让位给楼宇和工具，避免挤到左上角。
        const alternate=[py,py-step,py+step].find(y=>y>step+65&&y<height-85&&!overlaps(y))
        if(alternate===undefined||px-half<left+5||px+half>width-right-10){
          label.hidden=true
          return
        }
        py=alternate
      }else{
        for(let i=0;i<8&&overlaps(py);i++)py-=step
        if(py<step){label.hidden=true;return}
      }
      label.style.transform='translate('+px+'px,'+py+'px) translate(-50%,-100%)'
    }
    label.style.visibility='visible'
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
    if(document.hidden||state.choosing||roaming?.paused)return
    if(state.motion)time+=dt
    const inside=!!state.selected
    if(!inside)move(time)
    if(roaming)return renderWalk(dt)
    if(state.camera==='walker'&&walker){
      walkTarget.copy(walker.position)
      walkTarget.y+=4*personSize
      if(flight){
        flight.target.copy(walkTarget)
        flight.eye.copy(walkTarget).add(walkOffset)
      }else{
        camera.position.sub(controls.target).add(walkTarget)
        controls.target.copy(walkTarget)
      }
    }
    if(flight){
      flight.progress=Math.min(1,flight.progress+dt/1.05)
      const t=state.motion?T.MathUtils.smootherstep(flight.progress,0,1):1
      camera.position.lerpVectors(flight.from,flight.eye,t)
      controls.target.lerpVectors(flight.origin,flight.target,t)
      if(t===1)flight=null
    }
    const near=Math.max(real ? .16 : 2,Math.min(35,controls.getDistance()*.008))
    if(Math.abs(near-camera.near)>.3){
      camera.near=near
      camera.updateProjectionMatrix()
    }
    shift()
    controls.autoRotate=state.camera==='orbit'&&!flight
    if(controls.autoRotate)reframe=null
    controls.update(dt);camera.updateMatrixWorld()
    if(pointer){highlight(pick(pointer));pointer=null}
    terrain.visible=!inside
    city.root.visible=state.layers.district
    if(!inside&&city.root.visible)city.daylight(state.day)
    if(!inside)kit?.daylight(state.day)
    illumination?.(state.day,controls.getDistance())
    context.visible=state.layers.buildings
    roads.visible=state.layers.roads;pipes.visible=state.layers.pipes
    // 近距离仍可跟踪管线，收窄标识以露出路面和行人脚步。
    const pipeWidth=T.MathUtils.smoothstep(controls.getDistance(),36,340)*.72+.28
    if(pipeWidth!==previousWidth && pipeShape){
      for(let i=0;i<pipeShape.count;i++)pipeShape.setZ(i,pipeZ[i]*pipeWidth)
      pipeShape.needsUpdate=true
      pipeBody.material.opacity=.1+.9*pipeWidth
      for(const p of pipes.children)if(!p.isInstancedMesh)p.scale.z=pipeWidth
      previousWidth=pipeWidth
    }
    if(!inside){
      const layers=Number(context.visible)+2*Number(roads.visible)
      renderer.shadowMap.needsUpdate=layers!==shadowLayers
      // 静态阴影更新时包含屏幕外的投影物，之后的常规帧只绘制当前视野内的实例。
      kit?.update(camera,height,renderer.shadowMap.needsUpdate)
      shadowLayers=layers
    }
    updateWeather(state.day,inside?'晴天':state.weather,state.motion?dt:0)
    fx.stage.visible=inside
    if(inside){
      scene.fog.color.set(state.day?0x224361:0x071a32)
      scene.fog.density=.00175
    }
    fx.clear()
    occupied.length=0
    if(real && !inside && state.layers.buildings){
      const site=campus.places[state.activeSite || hovered?.site?.id]
      if(site?.wing)fx.outline(site.wing,2.1)
      if(state.activeSite && site)project('active-place',...location(site))
    }
    // 相对于该屏幕的校园全景聚合楼名，复位后始终能重新查看各楼宇。
    const threshold=Math.min(homeRadius*1.26,(homeRadius+controls.maxDistance)/2)
    overview=!state.detail&&state.layers.buildings&&controls.getDistance()>threshold+1
    topOfCampus=westEdge=Infinity
    eastEdge=-Infinity
    const drawRoad=!inside&&state.layers.roads
    fx.roads(drawRoad&&streets[state.road],drawRoad&&streets[hovered?.road])
    if(drawRoad&&streets[state.road]){
      const [[x,z],[u,v]]=streets[state.road]
      project('road-'+state.road,(x+u)/2,6,(z+v)/2)
    }
    for(const m of blocks){
      const {b,section}=m,selected=state.selected===b.id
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
        if(m.wall)m.wall.emissive.set(over?'#235273':hot?'#123e58':'#000000')
        for(const c of m.shell.children){
          if(!c.isInstancedMesh||c.material.isMeshBasicMaterial)continue
          c.material.color.set(color).lerp(white,over?.86:.32)
          c.material.emissive.set(over?'#227198':hot?'#125069':'#000000')
        }
        if(over&&!real)fx.outline(b,3.9)
        if(hot)fx.beacon(b.x,4,b.center,Math.hypot(b.w,b.d)*.62,color,time)
        const [x,,z]=real?anchor(campus,b.id):[b.x,0,b.center]
        project(b.id,x,m.top+(real?2:8),z,null,true)
        continue
      }
      fx.stage.position.set(b.x,-3,b.center)
      m.decks.forEach((deck,i)=>{
        const inactive=!!state.floor&&state.floor!==i+1
        deck.position.y=i*(level+(rise-level)*m.open)
        deck.visible=!inactive||!state.activeDevice
        dim(deck,inactive)
        if(!state.floor)project('floor-'+(i+1),b.x,deck.position.y+3,b.center,section)
        if(i+1===(state.floor||hovered?.floor))fx.outline(section,deck.position.y+2)
      })
      for(const {dev,deck,unit} of m.machines){
        unit.visible=state.layers.devices&&(!state.floor||state.floor===dev.floor)
        if(!unit.visible)continue
        const x=b.x+unit.position.x,z=b.center+unit.position.z
        if(dev.id===(state.activeDevice||hovered?.dev?.id)){
          fx.beacon(x,deck.position.y+3.41,z,dev.name==='新风机组'?12.8:9,statuses[dev.state],time)
        }
        if(state.floor)project(dev.id,x,deck.position.y+unit.userData.height,z)
      }
    }
    const campusPin=host.querySelector('[data-mark="campus"]')
    if(campusPin){
      campusPin.hidden=!overview||!Number.isFinite(topOfCampus)
      if(!campusPin.hidden){
        campusPin.style.visibility='visible'
        campusPin.style.transform='translate('+Math.round((westEdge+eastEdge)/2)+'px,'+Math.round(topOfCampus-14)+'px) translate(-50%,-100%)'
      }
    }
    if(state.layers.places&&!state.detail){
      for(const site of poi){
        if(overview){
          const label=host.querySelector('[data-mark="'+site.id+'"]')
          if(label)label.hidden=true
        }else project(site.id,...location(site))
      }
    }
    if(real&&state.layers.labels&&state.layers.buildings&&!state.detail){
      const pins=!overview&&roofPositions(camera,{...padding(),width,height,compact},occupied)
      for(const label of host.querySelectorAll('[data-roof]')){
        const spot=pins&&pins.get(label.dataset.roof)
        if(label.hidden===!!spot)label.hidden=!spot
        if(!spot)continue
        const placement='translate('+spot.x+'px,'+spot.y+'px) translate(-50%,-100%)'
        if(label.style.transform!==placement)label.style.transform=placement
        label.style.visibility='visible'
      }
    }
    classmates.update(camera,time,state.motion?dt:0,!inside&&roads.visible,undefined,state.day)
    orient?.(camera,state,{...padding(),width,height,compact},occupied,controls.getDistance())
    renderer.render(scene,camera)
  }
  render(performance.now())
  function destroy(){
    cancelAnimationFrame(frame);observer.disconnect()
    roaming?.dispose()
    classmates.dispose()
    materials?.dispose()
    plants?.dispose()
    controls.dispose()
    terrain.remove(city.root)
    city.dispose()
    const textures=new Set()
    scene.traverse(obj=>{
      if(!obj.userData.kit&&obj.material?.map)textures.add(obj.material.map)
      obj.shadow?.dispose()
      if(!obj.userData.kit){
        obj.geometry?.dispose()
        obj.material?.dispose()
      }
      if(obj.isInstancedMesh)obj.dispose()
    })
    for(const texture of textures)texture.dispose()
    kit?.dispose()
    renderer.dispose();canvas.remove()
  }
  return {home,focus,exterior,zoom,resize,destroy,viewpoint,pan,floor,device,road,hotspot,focusPoint,north,street,startWalk,endWalk}
}
