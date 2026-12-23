import * as T from 'three'
import { getCampus, roadWidth } from '../campus-data.js'
import { contains, randomStream } from '../district-layout.js'
import { footprint, offset, point } from '../nanshan/buildings.js'
import { terraces } from '../nanshan/grounds.js'

const rad=Math.PI/180
const cross=([x,z],[u,v],[a,b])=>(u-x)*(b-z)-(v-z)*(a-x)
const eachEdge=(shape,fn)=>shape.forEach((p,i)=>fn(p,shape[(i+1)%shape.length],i))
const corners=(x,z,w,d,a=0)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>offset(x,z,a,i*w/2,j*d/2))

// 从实际校界和出入口求一个带圆角的沙盘边框，保留伸出校界的示意路段。
function outline(campus) {
  const points=[...campus.boundary,...Object.values(campus.nodes)]
  for(const b of campus.buildings)points.push(...corners(b.x,b.center,b.w,b.d))
  const half=pts=>{
    const out=[]
    for(const p of pts){
      while(out.length>1&&cross(out.at(-2),out.at(-1),p)<=0)out.pop()
      out.push(p)
    }
    return out.slice(0,-1)
  }
  const hull=src=>{
    const pts=src.slice().sort(([x,z],[u,v])=>x-u||z-v)
    return [...half(pts),...half(pts.reverse())]
  }
  return hull(hull(points).flatMap(([x,z])=>Array.from({length:20},(_,i)=>offset(x,z,i*18,campus.wings?23:37,0))))
}

// 把延伸到城市的水系裁到当前底座的真实边缘。
function clip(loop,border){
  let poly=loop
  eachEdge(border,(a,b)=>{
    const next=[]
    eachEdge(poly,(p,q)=>{
      const f=cross(a,b,p),g=cross(a,b,q)
      if(f>=0)next.push(p)
      if((f<0)!==(g<0)){
        const t=f/(f-g)
        next.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])])
      }
    })
    poly=next
  })
  return poly
}

// 只合并小比例下仍然可见的面。每座校区一份网格和一份顶点色材质。
function meshBuilder(){
  const positions=[],colors=[],cache=new Map()
  function triangle(a,b,c,color){
    positions.push(...a,...b,...c)
    if(!cache.has(color))cache.set(color,new T.Color(color).toArray())
    const rgb=cache.get(color)
    colors.push(...rgb,...rgb,...rgb)
  }
  function face(a,b,c,d,color){
    triangle(a,b,c,color)
    triangle(a,c,d,color)
  }
  function flat(poly,y,color){
    if(poly.length<3)return
    const v=poly.map(([x,z])=>[x,y,z])
    const indices=T.ShapeUtils.triangulateShape(poly.map(([x,z])=>new T.Vector2(x,z)),[])
    for(const [i,j,k] of indices)triangle(v[k],v[j],v[i],color)
  }
  function rim(poly,y,h,color){
    eachEdge(poly,([x,z],[u,v])=>face([x,y,z],[x,h,z],[u,h,v],[u,y,v],color))
  }
  function slab(poly,y,h,color,top=color){
    if(h>y)rim(poly,y,h,color)
    flat(poly,h,top)
  }
  function box(x,z,w,d,y,h,color,a=0,top=color){
    const poly=corners(x,z,w,d,a)
    if(h>y)rim(poly,y,h,color)
    const [p,q,r,s]=poly.map(([u,v])=>[u,h,v])
    face(s,r,q,p,top)
  }
  function finish(){
    const mesh=new T.BufferGeometry()
    mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    mesh.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    mesh.computeVertexNormals()
    mesh.computeBoundingBox()
    return mesh
  }
  return {triangle,face,box,slab,rim,flat,finish}
}

const palettes={
  nanshan:['#96c964','#2d9369','#f9d285','#f7efd9','#42657c'],
  hexi:['#9bcd7c','#3d9f72','#e3b55d','#fbd6a2','#407f97'],
  hedong:['#a9d48a','#459868','#fed27e','#f8f0d4','#508697'],
  lanting:['#87bb5e','#168362','#e9b471','#ffefd1','#396777'],
  shangyu:['#aad479','#42966c','#e8bd61','#f4d3b9','#577e9a'],
  songliuling:['#acbf6f','#679557','#f5ad54','#f7dfc3','#526875']
}

// 教学区、宿舍、门廊都取正式模型的平面和层数，远景用窗带和格栅代替逐窗造型。
function architecture(g,campus,colors){
  const [, , ,ivory,roof]=colors,real=!!campus.wings
  const buildings=real?campus.wings:campus.buildings.map(b=>({
    id:b.id,x:b.x,z:b.center,w:b.w,d:b.d,h:b.height,base:0,floors:b.floors,angle:0
  }))
  for(const b of buildings){
    const {x,z,w,d,angle:a,id,kind}=b
    const h=b.h*(real?1.65:1),y=3+b.base*1.45
    const wall=kind==='highrise'?'#eadcc5':ivory
    const box=(u,v,l,t,lo,hi,c,top)=>g.box(...offset(x,z,a,u,v),l,t,y+lo,y+hi,c,a,top)
    if(!b.base)g.box(x,z,w+6,d+6,.98,3.07,'#e8d9b5',a)
    if(kind==='portal'){
      for(const s of [-1,1])box(-w*.5,s*(d/2-.46),1.14,1.15,3-y,.2,ivory)
      box(0,0,w+.2,d,0,h,ivory,roof)
      continue
    }
    box(0,0,w,d,0,h,wall)
    box(0,0,w+1.2,d+1.2,h,h+1.42,real?'#e9e8de':'#ece3cb',roof)
    if(b.base)continue
    const n=Math.min(8,b.floors)
    for(let i=0;i<n;i++){
      const depth=h/n
      for(const s of [-1,1]){
        const tint=i%2?'#517794':'#446886'
        box(0,s*d*.5,w*.91,1.05,(i+.26)*depth,(i+.8)*depth,tint)
        if(d>10)box(s*w*.5,0,.9,d*.72,(i+.26)*depth,(i+.8)*depth,tint)
      }
    }
    for(const s of [-1,1]){
      const count=Math.ceil(w/(real?12:28))
      for(let k=1;k<count;k++)box((k/count-.5)*w,s*d/2,real?1.16:3.3,1.7,0,h,wall)
    }
    if(!real&&id==='library'){
      box(0,0,46,39,h+1,h+37,ivory)
      box(0,0,51,45,h+37,h+41,roof)
      const v=corners(x,z,54,46)
      eachEdge(v,([u,v],[j,k])=>g.triangle([u,y+h+41,v],[x,y+h+62,z],[j,y+h+41,k],roof))
      for(const s of [-1,1])box(0,s*20,22,1,h+9,h+30,'#f4ac52')
    }else if(!real&&['food','hall'].includes(id)){
      for(let k=-5;k<=5;k++){
        const height=h+4+13*(1-(k/5)**2)
        box(0,k*d/11,w+4,d/11+.25,h,height,k%2?'#68bfbb':'#64aeae')
      }
    }else if(w>20){
      box(w*.27,0,w*.2,d*.64,h+1,h+(real?3.4:9.2),wall,'#a3b6b5')
      if(!real||kind==='highrise'){
        for(let i=0;i<3;i++)box(w*(i*.115-.355),0,w*.094,d*.66,h+1.1,h+2.4,'#244766')
      }
    }
  }
}

// 场地边缘为左右半圆，方向与正式操场一致。南山保留分层看台与球场。
function sports(g,campus){
  const [x,z,w,d]=campus.track,r=w/2,v=(d-w)/2
  const oval=radius=>Array.from({length:34},(_,i)=>{
    const a=(i%17)*Math.PI/16+(i>16?Math.PI:0)
    return [x+radius*Math.cos(a),z+(i>16?-v:v)+radius*Math.sin(a)]
  })
  g.slab(oval(r+1),.8,3.1,'#e9ce9b')
  for(const [i,c] of ['#da5132','#ffb698','#d04e34','#ffb793','#ec6740','#7dc55e'].entries())
    g.flat(oval(r*(1-.041*i)),3.25+i*.065,c)
  for(const s of [-1,1]){
    g.box(x+s*w*.24,z,1,d*.56,3.75,3.75,'#fdffda')
    g.box(x,z+s*d*.28,w*.49,1,3.75,3.75,'#fdffda')
  }
  g.box(x,z,w*.49,1,3.75,3.75,'#fdffda')
  if(!campus.wings)return
  for(const [u,b,l,t,h] of terraces)g.box(...point(u,b),l*.79,t*.79,1,3+h*1.14,'#ceb779',0,'#dbc786')
  for(const p of campus.pitches){
    const y=3.2+p.level*1.14
    g.box(p.x,p.z,p.w,p.d,y,y,'#e5e1ad')
    g.box(p.x,p.z,p.w-1.3,p.d-1.2,y+.15,y+.15,p.game==='football'?'#71b764':'#db663c')
    g.box(p.x,p.z,p.w*.62,p.d*.79,y+.3,y+.3,p.game==='football'?'#5caa6b':'#41a996')
  }
  for(let i=0;i<7;i++)g.box(...point(117+i*3.6,236),3.1,145,1,4+2*i,'#478fc5',0,i%2?'#386999':'#f5fbf5')
}

// 低面数山丘与树冠仍有实体高度。水道、主路和房屋投影内不布置树木。
function garden(g,campus,outline,colors,random) {
  const real=!!campus.wings
  const buildings=real?campus.wings:campus.buildings.map(b=>({...b,z:b.center,angle:0}))
  const blocks=buildings.map(b=>({x:b.x,z:b.z,w:b.w/2,d:b.d/2,c:Math.cos(b.angle*rad),s:Math.sin(b.angle*rad)}))
  for(const [x,z,w,d] of [campus.track,campus.courts].filter(Boolean))blocks.push({x,z,w:w/2,d:d/2,c:1,s:0})
  const roads=campus.streets.map(([[x,z],[u,v]],i)=>{
    const a=Math.atan2(v-z,u-x)
    return {x:(x+u)/2,z:(z+v)/2,c:Math.cos(a),s:Math.sin(a),w:Math.hypot(v-z,u-x)/2,d:(campus.roadInfo?.[i].width??roadWidth)/2}
  })
  const all=[...blocks,...roads]
  function allowed(x,z,pad){
    if(!contains(outline,[x,z])||campus.water.some(poly=>contains(poly,[x,z])))return false
    return !all.some(b=>Math.abs((x-b.x)*b.c+(z-b.z)*b.s)<b.w+pad&&Math.abs((z-b.z)*b.c-(x-b.x)*b.s)<b.d+pad)
  }
  // 地面与树干共用一份高度场，山缘保持在边框内。
  const height=(x,z)=>{
    let h=0
    for(const [u,v,w,d,y] of campus.hills)h=Math.max(h,y*Math.max(0,1-((x-u)/w)**2-((z-v)/d)**2)**2)
    return h
  }
  const step=22,terrain=new Map()
  const vertex=(x,z)=>{
    const k=x*5000+z
    if(!terrain.has(k)){
      const inside=contains(outline,[x,z])
      const y=inside&&allowed(x,z,15)?height(x,z):0
      terrain.set(k,inside?[x,y?1+y:0,z]:null)
    }
    return terrain.get(k)
  }
  for(let x=0;x<1170;x+=step)for(let z=0;z<890;z+=step){
    const v=[vertex(x,z),vertex(x+step,z),vertex(x+step,z+step),vertex(x,z+step)]
    if(v.every(Boolean)&&v.some(p=>p[1]>1))g.face(v[3],v[2],v[1],v[0],random()>.55?'#87b75b':'#94c45e')
  }
  function tree(x,z,size){
    if(!allowed(x,z,size*.43))return
    const y=allowed(x,z,14)?height(x,z)*.95:0
    const r=size*.4,h=size+y
    const c=random()>.91?colors[2]:random()>.4?colors[1]:'#57a258'
    const ring=Array.from({length:5},(_,i)=>offset(x,z,i*72,r,0))
    eachEdge(ring,([u,v],[p,q])=>{
      g.triangle([u,h-size*.37,v],[x,h,z],[p,h-size*.37,q],c)
      g.triangle([p,h-size*.37,q],[x,y-1,z],[u,h-size*.37,v],c)
    })
  }
  for(let i=0;i<1050;i++){
    const x=random()*1110,z=random()*840
    if(height(x,z)>2||i%3===0)tree(x,z,(real?12:18)+random()*(real?15:23))
  }
  for(const b of roads)for(const s of [-1,1])for(let u=-b.w+9;u<b.w;u+=real?17:33){
    const v=s*(b.d+(real?6:13))
    tree(b.x+u*b.c-v*b.s,b.z+u*b.s+v*b.c,(real?10:17)*(1+random()*.47))
  }
}

// 模型以校界中心为原点，返回世界尺寸供舞台在任意朝向下精确取景。
export function buildMiniature(key){
  const campus=getCampus(key),g=meshBuilder(),border=outline(campus),palette=palettes[key]
  const random=randomStream(1142+Object.keys(palettes).indexOf(key))
  g.slab(border,-52,-34,'#193454','#305b77')
  g.rim(border,-34,-28,'#54e8ff')
  g.rim(border,-28,-6,'#376286')
  g.slab(border,-6,1,'#b9c696',palette[0])
  for(const lake of campus.water){
    g.slab(clip(lake,border),1.1,1.8,'#62c6de','#39bfd8')
  }
  for(const [i,[[x,z],[u,v]]] of campus.streets.entries()){
    const d=campus.roadInfo?.[i].width??roadWidth,w=Math.max(4.5,d)
    const length=Math.hypot(u-x,v-z)+w*.67,angle=Math.atan2(v-z,u-x)/rad
    const road=(width,y,color)=>g.box((x+u)/2,(z+v)/2,length,width,y,y,color,angle)
    road(w+4,2.02+i*.001,'#dce3bd');road(w,2.34+i*.001,'#748794')
    if(w>12)road(1.4,2.67,'#f8e3aa')
  }
  sports(g,campus)
  architecture(g,campus,palette)
  garden(g,campus,border,palette,random)
  const geometry=g.finish()
  const center=geometry.boundingBox.getCenter(new T.Vector3())
  geometry.translate(-center.x,-18,-center.z)
  geometry.computeBoundingSphere()
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  const mesh=new T.Mesh(geometry,material)
  mesh.name=campus.name+' · 校区沙盘'
  return mesh
}
