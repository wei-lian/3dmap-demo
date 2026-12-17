import * as T from 'three'
import { floorHeight,roadWidth } from './campus-data.js'
import { furnishFloor, buildEquipment } from './interior.js'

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
      const geometry=key.startsWith('box')?new T.BoxGeometry():key.startsWith('crown')?new T.DodecahedronGeometry(.5):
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
      const mesh=new T.InstancedMesh(geometry,material,items.length)
      items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)})
      parent.add(mesh)
    }
  }
  return {box,crown,cone,round,finish}
}
function randomSeed(seed){
  return ()=>{ seed=(seed*16807)%2147483647; return seed/2147483647 }
}
export const level=floorHeight
export const rise=42
export const statuses={'正常':'#35f3bd','在线':'#35f3bd','预警':'#ffae41','异常':'#ff5168','离线':'#96a6ba'}

// 外立面与剖面分开构建，展开时移走外壳，楼板和设备一起移动。
export function model(b,parent){
  const root=new T.Group(), shell=new T.Group(), interior=new T.Group(), machines=[], decks=[]
  parent.add(root);root.add(shell,interior);root.position.set(b.x,0,b.center)
  const {w,d,floors,id}=b, h=floors*level, random=randomSeed(w)
  const {box,round,cone,finish}=batch(shell)
  const stone='#b4cbdf', trim='#e2f3ff', glass='#24476b', dark='#2f5179'
  const accent=new T.MeshBasicMaterial({color:'#59cbff'})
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
  for(let i=0;i<floors;i++) {
    const deck=new T.Group(),inside=batch(deck,true)
    decks.push(deck);interior.add(deck)
    furnishFloor(inside,b,i+1)
    for(const dev of b.levels[i].devices){
      const unit=new T.Group(),parts=batch(unit,true)
      unit.position.set(dev.x,0,dev.z)
      unit.userData.height=buildEquipment(parts,dev,statuses[dev.state])
      deck.add(unit)
      parts.finish()
      machines.push({dev,deck,unit})
    }
    inside.finish()
  }
  return {b,root,shell,interior,accent,machines,decks,top:h+(id==='library'?50:17)}
}


// 自定义地块及水系共用校区多边形数据，三维模型与手绘底图保持一致。
function surface(scene,points,y,color) {
  const shape=new T.Shape(points.map(([x,z])=>new T.Vector2(x,-z)))
  const m=new T.Mesh(new T.ShapeGeometry(shape),new T.MeshLambertMaterial({color,side:T.DoubleSide}))
  m.rotation.x=-Math.PI/2;m.position.y=y;scene.add(m)
}
export function landscape(scene,campus){
  const roads=new T.Group(),pipes=new T.Group(),context=new T.Group()
  scene.add(roads,pipes,context)
  const ground=batch(scene),build=batch(context),street=batch(roads),pipe=batch(pipes)
  const random=randomSeed(1714)
  ground.box(600,-4,410,6400,6,6300,'#436070')
  surface(scene,campus.boundary,0,'#52876c')
  for(const shape of campus.water)surface(scene,shape,.52,'#27afcd')
  for(let x=-1480;x<2650;x+=147)for(let z=-1300;z<2220;z+=132){
    if(x>-110&&x<1270&&z>-90&&z<910)continue
    const h=8+random()**3*97
    ground.box(x,h/2-2,z,75+random()*44,h,76,'#486884')
    ground.box(x,h-1,z,50,7,52,'#324e68')
    ground.box(x,-.5,z,136,2,123,'#365471')
  }
  for(const [x,z,w,d] of campus.extras){
    build.box(x,13,z,w,26,d,'#a9bfd4')
    build.box(x,27,z,w+3,3,d+3,'#51677b')
    for(let i=0;i<3;i++)build.box(x,5+i*8,z+d/2,w-6,3,1,'#537f9d',true)
  }
  function tree(x,y,z,size) {
    ground.box(x,y+size*.3,z,1.8,size*.6,1.8,'#644e39')
    ground.crown(x,y+size*.77,z,size*.75,size,size*.81,['#62b674','#2e846b','#58916a','#3b9d86'][Math.floor(random()*4)])
  }
  // 采样连续的椭圆山体生成高度网格，树干下端与山坡相接。
  for(const [cx,cz,w,d,h] of campus.hills){
    function altitude(a,b){
      const r=Math.max(0,1-a*a-b*b)
      return h*r*r*(.91+.1*Math.sin(a*6+b*3)+.12*Math.cos(b*8))-.6
    }
    const geo=new T.PlaneGeometry(2*w,2*d,34,34)
    geo.rotateX(-Math.PI/2)
    const p=geo.attributes.position
    for(let i=0;i<p.count;i++)p.setY(i,altitude(p.getX(i)/w,p.getZ(i)/d))
    geo.computeVertexNormals()
    const hill=new T.Mesh(geo,new T.MeshLambertMaterial({color:'#468766',flatShading:true}))
    hill.position.set(cx,0,cz);scene.add(hill)
    for(let i=0;i<Math.min(w*d/310,105);i++){
      const a=random()*2-1,b=random()*2-1
      if(a*a+b*b<.89)tree(cx+w*a,altitude(a,b)-3,cz+d*b,16+random()*24)
    }
  }
  for(const [[x,z],[u,v]] of campus.streets){
    const len=Math.hypot(u-x,v-z),angle=-Math.atan2(v-z,u-x)
    const cos=(u-x)/len,sin=(v-z)/len
    const strip=(batch,y,w,c,lit=false)=>batch.box((x+u)/2,y,(z+v)/2,len+w*.65,.35,w,c,lit,angle)
    strip(street,1,roadWidth+6,'#a4babe');strip(street,1.55,roadWidth,'#435065')
    strip(pipe,2.2,1.85,'#45e7ff',true)
    for(let i=24;i<len-12;i+=48){
      const a=x+cos*i,b=z+sin*i
      if(i%144===24)street.box(a,1.92,b,5,.16,.55,'#ffdc8c',true,angle)
      for(const side of [-1,1]){
        if((Math.floor(i/48)+side+campus.name.length)%3===0)continue
        const tx=a-sin*16*side,tz=b+cos*16*side
        if(random()>.49)tree(tx,0,tz,10+random()*9)
        if(i%144===24){
          street.box(tx,9,tz,1,18,1,'#617890')
          street.round(tx,19,tz,4,3,4,'#ffe09c',true)
        }
      }
    }
  }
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
  ground.finish();street.finish();pipe.finish();build.finish()
  return {roads,pipes,context}
}
