import * as T from 'three'
import { streets } from './campus-data.js'

// 同一批静态构件按几何体和材质合并成实例，避免为每扇窗和每棵树单独绘制。
function batch(parent) {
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
        new T.CylinderGeometry(key.startsWith('cone')?0:.5,.5,1,32)
      const mesh=new T.InstancedMesh(geometry,key.endsWith('1')?new T.MeshBasicMaterial():new T.MeshLambertMaterial({flatShading:true}),items.length)
      items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)})
      parent.add(mesh)
    }
  }
  return {box,crown,cone,round,finish}
}
function randomSeed(seed){
  return ()=>{ seed=(seed*16807)%2147483647; return seed/2147483647 }
}
export const level=20
export const rise=42
export const statuses={'在线':'#35f3bd','预警':'#ffae41','离线':'#ff657e'}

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
  const classic=id==='library'||id==='history', hall=id==='gym'||id==='arts'
  box(0,h/2,0,w,h,d,glass)
  box(0,2,0,w+9,4,d+9,stone)
  for(let i=0;i<floors;i++){
    const y=i*level
    box(0,y+2,0,w+3,3,d+3,stone)
    for (const side of [-1,1]) {
      for(let x=-w/2+6;x<w/2-2;x+=10){
        const c=random()>.25?(random()>.22?'#8bccff':'#ffdfa2'):'#31597c'
        box(x,y+11,side*(d/2+.4),7,11,1,c,true)
      }
      for(let z=-d/2+6;z<d/2-2;z+=10) box(side*(w/2+.4),y+11,z,1,11,7,random()>.55?'#76b9f0':'#244a74',true)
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
    if(id==='stats'||id==='lab') {
      box(0,h*.54,d/2,31,h*1.08,15,glass)
      for(let i=-2;i<=2;i++) edge(i*6,h*.58,d/2+8,1.6,h*.94,1.5)
    }
  }
  finish()
  for(let i=0;i<floors;i++) {
    const deck=new T.Group(), inside=batch(deck)
    decks.push(deck); interior.add(deck)
    inside.box(0,1,0,w+2,2,d+2,'#5bbef4',true)
    inside.box(0,2,0,w,2,d,stone)
    inside.box(0,10,-d*.48,w,16,3,dark)
    for(let j=-2;j<=2;j++){
      inside.box(j*w/5,10,-d*.23,2,15,d*.48,trim)
      inside.box(j*w/5+w*.05,6,-d*.3,10,6,9,glass)
      inside.box(j*w/5,12,d*.48,2,20,2,trim)
    }
    for (const dev of b.devices.filter(dev=>dev.floor===i+1)){
      const {x,z}=dev, color=statuses[dev.state]
      const unit=new T.Group(),parts=batch(unit)
      deck.add(unit)
      parts.box(x,12,z,17,18,13,'#11233d')
      for(let k=0;k<4;k++) parts.box(x,6+k*4,z+6.6,12,1,1,color,true)
      parts.round(x,22,z,6,2,6,color,true)
      parts.finish()
      machines.push({dev,deck,unit})
    }
    inside.finish()
  }
  return {b,root,shell,interior,accent,machines,decks,top:h+(id==='library'?50:17)}
}

// 道路、树阵、河道和周围街区分批构造，路面与管线可独立开关。
export function landscape(scene) {
  const ground=batch(scene),roads=new T.Group(),pipes=new T.Group(),random=randomSeed(53)
  scene.add(roads,pipes)
  const street=batch(roads),pipe=batch(pipes)
  ground.box(600,-6,400,7600,10,7000,'#253e5a')
  ground.box(600,-2,410,1120,4,780,'#508978')
  ground.box(600,-1,410,1100,3,760,'#468675')
  for(let x=-1600;x<2800;x+=165) for(let z=-1600;z<2500;z+=150){
    if(x>-100&&x<1310 && z>-180&&z<1010) continue
    const h=16+random()**2*140
    ground.box(x,h/2-2,z,84+random()*45,h,87,['#405c78','#2d4966','#385670'][Math.floor(random()*3)])
    ground.box(x,h-1,z,50,7,52,'#324e68')
    ground.box(x,-.5,z,144,2,130,'#365471')
  }
  for (const z of [-53,919]){
    ground.box(600,0,z,3950,1,108,'#209bb2')
    for(let j=0;j<360;j++) ground.box(random()*2400-600,1,z+random()*100-50,random()*29,1,1,'#5eafc6')
    for(const x of [115,600,1085]) {
      ground.box(x,1,z,48,3,140,'#698198')
      for(const s of [-1,1]) ground.box(x+s*23,4,z,2,2,142,'#8ad8ff',true)
    }
  }
  function tree(x,z,size){
    ground.round(x,size*.3,z,2,size*.6,2,'#725843')
    ground.crown(x,size*.75,z,size*.73,size,size*.73,['#45aa82','#72b574','#20977c','#5e9384'][Math.floor(random()*4)])
    ground.round(x+2,.8,z+3,size*.91,.3,size*.82,'#2a615a')
  }
  for(const [[x,z],[u,v]] of streets){
    const hor=x!==u,length=hor?u-x:v-z
    const strip=(offset,y,w,h,c,lit=false)=>street.box((u+x)/2+(hor?0:offset),y,(v+z)/2+(hor?offset:0),hor?length:w,h,hor?w:length,c,lit)
    strip(0,.75,35,.55,'#a0b9b8');strip(0,1.15,24,.45,'#394f64')
    pipe.box((x+u)/2,4,(z+v)/2,hor?length:3,2,hor?3:length,'#35e7ff',true)
    for(let i=8;i<length;i+=20){
      const a=hor?x+i:x,c=hor?z:z+i
      street.box(a,1.6,c,hor?10:1,.1,hor?1:10,'#e9c48a')
      if(streets.some(([[m,n],[k,l]])=>(hor?m===k&&Math.abs(m-a)<22&&n<=z&&l>=z:n===l&&Math.abs(n-c)<22&&m<=x&&k>=x)))continue
      for(const s of [-1,1]){
        if (i%80===8) {
          street.box(a+(hor?0:14*s),8,c+(hor?14*s:0),1,15,1,'#8ca4b2')
          street.round(a+(hor?0:14*s),16,c+(hor?14*s:0),4,3,4,'#ffdd92',true)
        }
        if(!hor||Math.abs(a-600)>42)tree(a+(hor?0:22*s),c+(hor?22*s:0),12+random()*14)
      }
    }
  }
  for (const x of [115,365,835,1085]) for(const z of [245,465,685])
    for(let j=-4;j<=4;j++) for(const s of [-1,1]) street.box(x+j*2.5,1.8,z+s*18,1.5,.2,7,'#d9e6ee')
  for(let j=0;j<165;j++) {
    const x=69+random()*1060
    if([115,365,600,835,1085].every(c=>Math.abs(x-c)>25)) tree(x,719+random()*36,14+random()*20)
  }
  for(const s of [-1,1]){
    ground.box(600+s*39,15,755,10,30,15,'#d1dded')
    ground.box(600+s*63,8,755,39,16,10,'#95b0bc')
    ground.box(600+s*63,17,755,40,1,11,'#ffecb0',true)
  }
  ground.box(600,32,755,112,8,20,'#72899b')
  ground.box(600,37,755,120,2,21,'#8dccff',true)
  // 环形跑道、球场分区与中央水景。
  for(let i=0;i<9;i++) ground.round(235,1+i*.25,365,207-i*6,.4,150-i*6,i===8?'#65b975':i%2?'#edbbaa':'#c96958')
  for(const s of [-1,1]) {
    ground.box(235,3.4,365+s*33,112,.3,1.6,0xffffff)
    ground.box(235+s*56,3.4,365,1.6,.3,66,0xffffff)
  }
  ground.box(235,3.4,365,1,.3,66,0xffffff)
  ground.round(235,3.3,365,25,.3,25,0xffffff);ground.round(235,3.6,365,22,.3,22,'#65b975')
  for (const [x,z,w,d] of [[715,588,158,136],[753,622,110,78],[670,614,65,55]]){
    ground.round(x,1,z,w+9,1,d+9,'#83ba9a')
    ground.round(x,2,z,w,1,d,'#27aec2')
  }
  for(let i=0;i<65;i++) ground.box(661+random()*106,3,556+random()*65,5+random()*15,.5,1,'#98ebe7')
  for(const x of [437,762]){
    ground.round(x,1,361,85,1,85,'#81ac98')
    ground.round(x,2,361,63,1,63,'#37aebd')
    for(let i=0;i<30;i++) tree(x+Math.cos(i)*48,361+Math.sin(i)*62,16+random()*15)
  }
  ground.finish();street.finish();pipe.finish()
  return {roads,pipes}
}
