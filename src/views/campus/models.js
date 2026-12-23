import * as T from 'three'
import { floorHeight,roadWidth } from './campus-data.js'
import { furnishFloor, buildEquipment } from './interior.js'
import { plantCampus } from './scenery.js'
import { groundCover } from './landscape-textures.js'
import { riverBanks } from './district-layout.js'
import { extraBuildings, outdoorFacilities, roadSurface, streetscape } from './site-plan.js'
export { createPedestrian } from './scenery.js'

// 同一批静态构件按几何体和材质合并成实例，避免为每扇窗和每棵树单独绘制。
function batch(parent,indoor=false) {
  const sets=new Map(), pose=new T.Object3D()
  function shape(type,x,y,z,w,h,d,color,lit=false,angle=0){
    const key=type+Number(lit)
    if(!sets.has(key)) sets.set(key,[])
    pose.position.set(x,y,z); pose.scale.set(w,h,d); pose.rotation.y=angle; pose.updateMatrix()
    sets.get(key).push([pose.matrix.clone(),new T.Color(color)])
  }
  const box=(...args)=>shape('box',...args)
  const crown=(...args)=>shape('crown',...args)
  const cone=(...args)=>shape('cone',...args)
  const round=(...args)=>shape('round',...args)
  function finish(){
    for(const [key,items] of sets){
      const geometry=key.startsWith('paint')?new T.PlaneGeometry().rotateX(-Math.PI/2):
        key.startsWith('box')?new T.BoxGeometry():key.startsWith('crown')?new T.DodecahedronGeometry(.5):
        new T.CylinderGeometry(key.startsWith('cone')?0:.5,.5,1,indoor?24:12)
      const luminous=key.endsWith('1')
      // 剖切后的室内使用固定工作照明，按朝向为实例基元着色，夜景也能区分立面和顶面。
      if(indoor&&!luminous){
        const n=geometry.attributes.normal,colors=[]
        for(let i=0;i<n.count;i++){
          const light=Math.max(.2,.45+.47*n.getY(i)+.22*n.getZ(i)-.14*n.getX(i))
          colors.push(light*.92,light,light*1.05)
        }
        geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
      }
      const material=indoor||luminous?new T.MeshBasicMaterial({vertexColors:indoor&&!luminous}):new T.MeshLambertMaterial({flatShading:true})
      if(key.startsWith('paint'))Object.assign(material,{polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
      const mesh=new T.InstancedMesh(geometry,material,items.length)
      items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)})
      parent.add(mesh)
    }
  }
  const paint=(x,y,z,w,d,color,angle)=>shape('paint',x,y,z,w,1,d,color,false,angle)
  return {box,crown,cone,round,paint,finish}
}
function randomSeed(seed){
  return ()=>{ seed=(seed*16807)%2147483647; return seed/2147483647 }
}
export const level=floorHeight
export const rise=42
export const statuses={'正常':'#35f3bd','在线':'#35f3bd','预警':'#ffae41','异常':'#ff5168','离线':'#96a6ba'}

// 外立面与剖面分开构建，展开时移走外壳，楼板和设备一起移动。
export function model(b,parent,kit){
  const root=new T.Group(), shell=new T.Group(), interior=new T.Group(), machines=[], decks=[]
  parent.add(root);root.add(shell,interior);root.position.set(b.x,0,b.center)
  const accent=new T.MeshBasicMaterial({color:'#59cbff'})
  const {wall,top}=kit?kit.building(shell,b,accent):b.wings?siteShell(b,shell,accent):fallbackShell(b,shell,accent)
  const section=b.section?{...b,...b.section}:b
  for(let i=0;i<b.floors;i++) {
    const deck=new T.Group(),inside=batch(deck,true)
    decks.push(deck);interior.add(deck)
    furnishFloor(inside,section,i+1)
    for(const dev of b.levels[i].devices){
      const unit=new T.Group(),parts=batch(unit,true)
      unit.position.set(dev.x*(section.w/b.w),0,dev.z*(section.d/b.d))
      unit.userData.height=buildEquipment(parts,dev,statuses[dev.state])
      deck.add(unit)
      parts.finish()
      machines.push({dev,deck,unit})
    }
    inside.finish()
  }
  return {b,section,root,shell,interior,accent,machines,decks,wall,top}
}

// 模型请求失败时仍按真实翼楼拼装，保留架空门廊、连廊和逐层窗带。
function simpleWings(target,wings,x=0,z=0) {
  for (const v of wings){
    const a=-v.angle*Math.PI/180, h=1.43+v.base
    const box=(y,w,t,d,color)=>target.box(v.x-x,y,v.z-z,w,t,d,color,false,a)
    box(h+v.h/2,v.w,v.h,v.d,'#e9e7de')
    if(v.kind!=='portal')for(let i=0;i<v.floors;i++)
      box(h+v.h*(i+.56)/v.floors,v.w*.94,v.h/v.floors*.5,v.d+.16,'#668798')
    box(h+v.h+.14,v.w+.32,.36,v.d+.24,'#63707a')
    if(v.kind==='portal')target.round(v.x-x,h/2,v.z-z,.8,h,.8,'#e5e5de')
  }
}
function siteShell(b,shell,accent) {
  const facade=batch(shell)
  simpleWings(facade,b.wings,b.x,b.center)
  facade.finish()
  const strip=new T.Mesh(new T.BoxGeometry(b.w*.73,.45,.4),accent)
  strip.position.set(0,b.height+1.8,b.d/2)
  shell.add(strip)
  return {top:b.height+2}
}

// 外部模型无法获取时保留原来的基础外壳及完整业务能力。
function fallbackShell(b,shell,accent){
  const {w,d,floors,id}=b, h=floors*level, random=randomSeed(w)
  const {box,round,cone,finish}=batch(shell)
  const stone='#b4cbdf', trim='#e2f3ff', glass='#24476b', dark='#2f5179'
  const edge=(x,y,z,a,c,e)=>{
    const beam=new T.Mesh(new T.BoxGeometry(a,c,e),accent)
    beam.position.set(x,y,z);shell.add(beam)
  }
  const classic=id==='library', hall=id==='hall'||id==='food'
  box(0,h/2,0,w,h,d,glass)
  box(0,2,0,w+9,4,d+9,stone)
  for(let i=0;i<floors;i++){
    const y=i*level
    box(0,y+2,0,w+3,3,d+3,stone)
    for (const side of [-1,1]) {
      for(let x=-w/2+6;x<w/2-2;x+=10){
        const c=random()>.25?(random()>.22?'#8bccff':'#ffdfa2'):'#31597c'
        box(x,y+8,side*(d/2+.4),7,8,1,c,true)
      }
      for(let z=-d/2+6;z<d/2-2;z+=10) box(side*(w/2+.4),y+8,z,1,8,7,random()>.55?'#76b9f0':'#244a74',true)
    }
  }
  for (const s of [-1,1]) {
    for(let x=-w/2;x<=w/2;x+=hall?12:30) box(x,h/2,s*(d/2+2),hall?3:4,h,4,stone)
    for(let z=-d/2;z<=d/2;z+=30) box(s*(w/2+1),h/2,z,4,h,5,stone)
    edge(0,h+4,s*(d/2+3),w+8,2.6,2.6)
    edge(s*(w/2+3),h+4,0,2.6,2.6,d+8)
    edge(s*(w/2+.7),h/2,d/2+1,1.8,h,1.8)
    // 对称翼楼、檐口及立柱。
    if(classic) {
      box(s*w*.39,h*.46,d*.49,w*.22,h*.92,20,stone)
      for(let j=0;j<4;j++) box(s*(w*.31+j*w*.05),h*.46,d*.49+10,5,h*.76,2,glass)
    }
  }
  box(0,h+1,0,w+8,4,d+8,trim)
  box(0,h+3,0,w-5,2,d-5,dark)
  for(let i=0;i<4;i++) box(0,i+1,d*.5+14-i*3,56-i*2,2,12,stone)
  box(0,16,d/2+6,52,3,21,trim)
  box(0,9,d/2+1,37,16,4,'#7fcdee',true)
  if(classic){
    const high=id==='library'?h+44:h+6
    for(let x=-40;x<=40;x+=10) round(x,h*.5,d/2+10,5,h,5,trim)
    box(0,h,d/2+6,96,6,25,trim)
    edge(0,h+4,d/2+18,96,2,2)
    box(0,(high+h)*.5,0,42,high-h,42,stone)
    box(0,high,0,49,4,49,trim)
    cone(0,high+15,0,60,29,60,'#284264')
    if(id==='library'){
      box(0,high+36,0,1,19,1,trim)
      for(let j=0;j<12;j++){
        const a=Math.PI*j/6
        box(Math.cos(a)*12,high-21+Math.sin(a)*12,21.4,2,2,1,'#fff2b3',true)
      }
      box(0,high-17,22,1,10,1,glass);box(3,high-21,22,7,1,1,glass)
    }
  } else if(hall){
    for(let i=-6;i<=6;i++){
      const y=h+6+(36-i*i)*.38
      box(0,y,i*d/14,w+8,4,d/13,trim)
      edge(w/2+4,y,i*d/14,2,2,d/13)
    }
  } else {
    box(-w*.26,h+8,-12,w*.35,11,37,stone)
    box(-w*.26,h+14,-12,w*.36,2,38,dark)
    for(let j=0;j<4;j++) for(let k=0;k<3;k++) box(j*14,h+5,k*15-20,12,3,13,'#487297')
    if(id==='east'||id==='lab') {
      box(0,h*.54,d/2,31,h*1.08,15,glass)
      for(let i=-2;i<=2;i++) edge(i*6,h*.58,d/2+8,1.6,h*.94,1.5)
    }
  }
  finish()
  return {top:h+(id==='library'?50:17)}
}


// 自定义地块及水系共用校区多边形数据，三维模型与手绘底图保持一致。
function surface(scene,points,y,color,map) {
  const shape=new T.Shape(points.map(([x,z])=>new T.Vector2(x,-z)))
  const m=new T.Mesh(new T.ShapeGeometry(shape),new T.MeshLambertMaterial({color,map,side:T.DoubleSide}))
  m.rotation.x=-Math.PI/2;m.position.y=y;scene.add(m)
}
export function landscape(scene,campus,kit){
  const roads=new T.Group(),pipes=new T.Group(),context=new T.Group()
  scene.add(roads,pipes,context)
  const ground=batch(scene),build=batch(context),street=batch(roads),pipe=batch(pipes)
  ground.box(600,-5,410,13800,6,13800,'#456c62')
  const grass=groundCover(),water=campus.water.length?groundCover(true):null
  const real=!!campus.wings
  surface(scene,campus.boundary,campus.turf||0,real?'#92b37a':'#619777',grass)
  for(const shape of riverBanks(campus))surface(scene,shape,real?1.46:.52,real?'#4d9d98':'#24aec3',water)
  // 配楼低于主楼，按进深区分瓦顶小楼和带机房的平顶楼。
  if (kit) kit.place(context,extraBuildings(campus))
  else for(const [x,z,w,d] of campus.extras){
    const levels=d>32?3:2, h=levels*8+2
    build.box(x,h/2,z,w,h,d,levels===3?'#c1cdd2':'#decfb8')
    build.box(x,h+.5,z,w+3,1.8,d+3,'#485f71')
    if(levels===2){
      for(const side of [-1,1])for(let j=0;j<5;j++){
        build.box(x,h+1.4+(4-j)*.87,z+side*(j+.5)*d/10,w+2,1.1,d/10+.18,j%2?'#65788a':'#5a7080')
      }
      build.box(x,h+5.9,z,w+4,1.25,1.6,'#364e65')
    }else{
      build.box(x,h+1.7,z,w-6,.7,d-6,'#8a9aa1')
      build.box(x+w*.25,h+3,z-d*.19,w*.26,4,8,'#d4dbdb')
      for(let i=0;i<3;i++)build.box(x-w*.21,h+2.4,z-7+i*7,w*.3,.6,5.7,'#315a76')
    }
    for(const side of [-1,1])for(let i=0;i<levels;i++){
      for(let dx=6;dx<w-3;dx+=9){
        build.box(x-w/2+dx,5+i*8,z+side*d/2,5.8,4,.8,'#54738b',true)
      }
      for(let dz=6;dz<d-3;dz+=9){
        build.box(x+side*w/2,5+i*8,z-d/2+dz,.8,4,4.8,'#4a657a',true)
      }
      build.box(x,8+i*8,z+side*d/2,w,.75,1.8,'#f1eadf')
    }
    build.box(x,3,z+d/2+1,10,6,1.5,'#324e68')
    build.box(x,7,z+d/2+3,16,1,7,'#e9dfbf')
  }
  const paving=streetscape(campus)
  const trees=[]
  const groundY=plantCampus(scene,campus,randomSeed(14719),grass,kit,paving.props,trees)
  if(kit){
    kit.place(roads,paving.props)
  }
  for(const {x,y,z,w,h,d,color,angle} of paving.strips) {
    if(h===0)street.paint(x,y,z,w,d,color,angle)
    else street.box(x,y,z,w,h,d,color,false,angle)
  }
  for(const [index,[[x,z],[u,v]]] of campus.streets.entries()){
    const len=Math.hypot(u-x,v-z),angle=-Math.atan2(v-z,u-x)
    const cos=(u-x)/len,sin=(v-z)/len
    const strip=(batch,y,w,c,lit=false)=>batch.box((x+u)/2,y,(z+v)/2,len+w*.65,.35,w,c,lit,angle)
    const bed=(top,w,c)=>street.box((x+u)/2,(top-.01)/2,(z+v)/2,len+w*.65,top+.01,w,c,false,angle)
    if (real) {
      const w=campus.roadInfo[index].width
      bed(1.59,w+(w<4 ? .8 : 3.3),'#c9c7bc')
      bed(roadSurface-.00036*(index%23),w,w<4?'#c3b39d':'#717980')
    } else {
      bed(1.175,roadWidth+9,'#a4babe');bed(roadSurface,roadWidth,'#435065')
    }
    strip(pipe,2.2,.92,'#45e7ff',true)
    if(kit||real)continue
    for(let i=24;i<len-12;i+=48){
      const a=x+cos*i,b=z+sin*i
      if(i%144===24)street.box(a,1.92,b,5,.16,.55,'#ffdc8c',true,angle)
      for(const side of [-1,1]){
        const tx=a-sin*16*side,tz=b+cos*16*side
        if(i%144===24){
          street.round(tx,1.1,tz,1.15,2.2,1.15,'#304453')
          street.round(tx,9,tz,.52,17,.52,'#53687b')
          street.round(tx,17,tz,2.12,.37,2.12,'#2a4152')
          street.round(tx,18,tz,1.7,1.7,1.7,'#fff1c7',true)
          street.round(tx,18.92,tz,2.4,.26,2.4,'#2a4152')
          street.cone(tx,19.43,tz,2.4,.84,2.4,'#435969')
          for(const s of [-1,1])street.box(tx+s*.84,18,tz,.12,1.7,.15,'#304453')
        }
      }
    }
  }
  if (kit) {
    const facilities=outdoorFacilities(campus)
    const structure=p=>real ? !['grounds','track'].includes(p.name) : p.name==='gate'
    kit.place(context,facilities.filter(structure))
    kit.place(scene,facilities.filter(p=>!structure(p)))
  } else if(real) {
    simpleWings(build,campus.wings.filter(v=>!campus.buildings.some(b=>b.id===v.id)))
    const [x,z,w,d]=campus.track
    ground.round(x,1.53,z,w,.22,d,'#c76b52')
    ground.round(x,1.67,z,w-14,.1,d-14,'#7db768')
    for (const court of campus.pitches) ground.box(court.x,1.7,court.z,court.w,.4,court.d,'#629682')
  } else legacyField(ground,build,campus)
  ground.finish();street.finish();pipe.finish();build.finish()
  return {roads,pipes,context,lamps:paving.lamps,walkways:paving.walkways,groundY,trees,paving}
}

function legacyField(ground,build,campus){
  const [gx,gz]=campus.nodes.gate
  for(const side of [-1,1])build.box(gx+side*31,14,gz,8,28,12,'#efd4b1')
  build.box(gx,30,gz,86,6,13,'#4d6e88')
  build.box(gx,33,gz,92,1,16,'#ffdfa2',true)
  const [x,z,w,d]=campus.track
  for(let i=0;i<=6;i++){
    const radius=w/2-i*2.5
    const color=i===6?'#68b96e':i%2?'#ffd9b7':'#bc6455'
    for(const dir of [-1,1])ground.round(x,1+i*.26,z+dir*(d-w)/2,radius*2,.3,radius*2,color)
    ground.box(x,1+i*.26,z,radius*2,.3,Math.max(1,d-w),color)
  }
  for(const s of [-1,1]){
    ground.box(x+s*w*.24,3,z,1,.2,d*.58,'#fff6dd')
    ground.box(x,3,z+s*d*.29,w*.49,.2,1,'#fff6dd')
  }
  ground.box(x,3,z,w*.49,.2,1,'#fff6dd')
  if(campus.courts){
    const [a,b,width,depth]=campus.courts
    for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){
      const u=a+i*width/3,v=b+j*depth/3
      ground.box(u,1,v,width/3-4,1,depth/3-3,'#db845e')
      ground.box(u,2,v,width/3-11,.4,depth/3-10,'#46988c')
      ground.box(u,2.5,v,width/3-8,.5,1,'#ffffff')
    }
  }
}
