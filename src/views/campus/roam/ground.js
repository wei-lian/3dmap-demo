import { roadWidth } from '../campus-data.js'
import { contains, riverBanks } from '../district-layout.js'
import { gateArc, offset, point, unit } from '../nanshan/buildings.js'
import { entryBeds, turf } from '../nanshan/grounds.js'
import { garden, trails } from '../nanshan/garden.js'
import { roadSurface } from '../site-plan.js'

const rad=Math.PI/180
const cellSize=24
const cell=p=>Math.floor(p/cellSize)
const cellKey=(x,z)=>x*4096+z

// 旧校区为模型比例。南山与测绘底图统一采用每米 0.79 场景单位。
export const metre=campus=>campus.wings?unit:3.8
export const gatePoint=(u,v)=>point(...offset(...gateArc.center,gateArc.axis,u,v))

// 分格登记建筑、山路、铺地和小型障碍，行走时只在脚下的小格中检测。
function index(){
  const cells=new Map()
  function register(shape,spanX,spanZ){
    const {x,z}=shape
    for(let i=cell(x-spanX);i<=cell(x+spanX);i++){
      for(let j=cell(z-spanZ);j<=cell(z+spanZ);j++){
        const key=cellKey(i,j)
        if(!cells.has(key))cells.set(key,[])
        cells.get(key).push(shape)
      }
    }
  }
  function box(x,z,w,d,angle,value){
    const c=Math.cos(angle),s=Math.sin(angle),a=w/2,b=d/2
    register({x,z,a,b,c,s,value},Math.abs(c)*a+Math.abs(s)*b,Math.abs(s)*a+Math.abs(c)*b)
  }
  function circle(x,z,r){
    register({x,z,r},r,r)
  }
  function strip([x,z],[u,v],width,value,extra=0){
    box((x+u)/2,(z+v)/2,Math.hypot(u-x,v-z)+extra,width,Math.atan2(v-z,u-x),value)
  }
  function entries(x,z){return cells.get(cellKey(cell(x),cell(z)))||[]}
  return {box,circle,strip,entries}
}

function overlaps(x,z,shape){
  const dx=x-shape.x,dz=z-shape.z
  if(shape.r)return dx*dx+dz*dz<shape.r*shape.r
  return Math.abs(dx*shape.c+dz*shape.s)<shape.a&&Math.abs(dz*shape.c-dx*shape.s)<shape.b
}

// 南山门楼、分车道、桥栏与湖边栈道复用生成校区几何体的坐标和角度。
function nanshan(campus,pads,solid,radius){
  const wall=(x,z,w,d,angle)=>solid.box(x,z,w+radius*2,d+radius*2,angle)
  for(const wing of campus.wings){
    if(!wing.base)wall(wing.x,wing.z,wing.w+.44,wing.d+.76,wing.angle*rad)
    else if(wing.kind==='portal'&&wing.bay>0){
      const angle=wing.angle-90-wing.step/2
      for(const r of [gateArc.radius-gateArc.halfDepth+.37,gateArc.radius+gateArc.halfDepth-.37]){
        wall(...point(...offset(...gateArc.center,angle,r,0)),1.03*unit,.64*unit,angle*rad)
      }
    }
  }
  // 体育中心为高差平台，西侧的景岳路留在通行范围内。
  wall(...point(184,236.5),138*unit,185*unit,0)
  for(const row of entryBeds){
    for(let i=1;i<row.length;i++){
      const [x,z,w]=row[i]
      solid.strip(gatePoint(...row[i-1]),gatePoint(x,z),w*unit+radius*2,0,radius*2)
    }
  }
  for(const s of [-1,1]){
    for(let i=0;i<7;i++)solid.circle(...gatePoint(i*4.05-12,s*10.7),.12*unit+radius)
    solid.circle(...gatePoint(-12,s*25.5),.21*unit+radius)
    pads.box(...gatePoint(0,s*7),46*unit,8.81*unit,gateArc.axis*rad,turf+.426*unit)
  }
  for(const [u,w,d,h] of [[-28,11.91,22.88,.423],[1,47,5.21,.559],[28,12,22.77,.42],[52,37,38.4,.41]]){
    pads.box(...gatePoint(u,0),w*unit,d*unit,gateArc.axis*rad,turf+h*unit)
  }
  campus.aprons.forEach(({x,z,w,d,angle},i)=>pads.box(x,z,w,d,angle*rad,turf+.07+i%37*.0011))
  for(const {x,z,w,d,angle} of campus.bridges){
    pads.box(x,z,w,d,angle*rad,roadSurface-.025+.01*unit)
    for(const side of [-1,1])wall(...offset(x,z,angle,0,d*.5*side),w,.13,angle*rad)
  }
  for(const [x,z] of garden.trees)solid.circle(...point(x,z),radius+.31)
  solid.circle(...point(...garden.cascade),radius+3.8)
  const [gx,gz]=garden.pavilion
  pads.box(...point(gx-1.4,gz),10.6*unit,7.36*unit,0,turf+.57*unit)
  for(const s of [-1,1])for(const v of [-1,1]){
    solid.circle(...point(gx+s*2.47,gz+v*2.47),radius+.15)
  }
  garden.deck.slice(1).forEach(([x,z],i)=>{
    const [a,b]=garden.deck[i],angle=Math.atan2(z-b,x-a)/rad
    pads.strip(point(a,b),point(x,z),3.37*unit,turf+(.84+.009*i)*unit,.6*unit)
    for(const side of [-1,1]){
      const end=(x,z)=>point(...offset(x,z,angle,0,side*1.54))
      solid.strip(end(a,b),end(x,z),2*radius+.105,0,.18)
    }
  })
  trails.forEach((path,i)=>{
    for(let j=1;j<path.length;j++)pads.strip(path[j-1],path[j],2.58*unit,-.12-i*.008,.18)
  })
}

// 校园道路和桥面在地形上方，水体与建筑不能从中穿过。
export function createGround(campus,{paving,groundY,trees=[],furniture=true,signs=[]}){
  const real=!!campus.wings,scale=metre(campus),radius=scale*.29
  const pads=index(),solid=index(),water=riverBanks(campus)
  if(real)nanshan(campus,pads,solid,radius)
  else for(const b of campus.buildings){
    solid.box(b.x,b.center,b.w+radius*2+2,b.d+radius*2+2,0)
  }
  for(const [x,z,w,d] of campus.extras)solid.box(x,z,w+radius*2,d+radius*2,0)
  for(const {x,z,h} of trees)solid.circle(x,z,radius+.031*h)
  for(const {at} of signs)solid.circle(...at,radius+.22*scale)
  if(furniture)for(const {name,x,z,radius:r,sx,angle} of paving.props){
    if(name==='bench')solid.box(x,z,10*sx+radius*2,3.4*sx+radius*2,-angle)
    else solid.circle(x,z,radius+(name==='lantern'?.65*sx:r*.82))
  }
  for(const {x,z,w,d,y,h,angle} of paving.strips){
    // 小于鞋长的人行道切缝按连续铺面计算。
    if(h>0)pads.box(x,z,w+.19,d,-angle,y+h/2)
  }
  campus.streets.forEach(([a,b],i)=>{
    const w=campus.roadInfo?.[i]?.width||roadWidth
    const margin=real?(w<4?.8:3.3):9
    pads.strip(a,b,w+margin,real?1.59:1.175,(w+margin)*.65)
    pads.strip(a,b,w,roadSurface-(real?.00036*(i%23):0),w*.65)
  })
  const [tx,tz,tw,td]=campus.track
  function elevation(x,z){
    if(!contains(campus.boundary,[x,z]))return null
    const base=groundY(x,z)
    let y=base,support=false
    for(const shape of pads.entries(x,z)){
      if(!overlaps(x,z,shape))continue
      if(shape.value<0)y=Math.max(y,base-shape.value)
      else {
        y=Math.max(y,shape.value)
        support=true
      }
    }
    if(!support&&water.some(outline=>contains(outline,[x,z])))return null
    const ex=Math.abs(x-tx),ez=Math.abs(z-tz)
    if(Math.hypot(ex,Math.max(0,ez-(td-tw)*.5))<tw*.5){
      const field=ex<tw*.362&&ez<td*.304
      y=Math.max(y,real?(field?1.7295:1.696):1.9)
    }
    return y
  }
  function blocked(x,z){return solid.entries(x,z).some(shape=>overlaps(x,z,shape))}
  function stand(x,z){
    if(blocked(x,z))return null
    const y=elevation(x,z)
    return y==null?null:{x,y,z}
  }
  // 每步不超过 15 厘米，在墙角尝试沿一个轴滑动，避免快走和低帧率下穿越门柱。
  function advance(position,dx,dz){
    const count=Math.max(1,Math.ceil(Math.hypot(dx,dz)/(.15*scale)))
    const a=dx/count,b=dz/count
    let p=position
    for(let i=0;i<count;i++){
      const {x,z}=p
      const next=stand(x+a,z+b)||(a&&stand(x+a,z))||(b&&stand(x,z+b))
      if(!next)break
      p=next
    }
    return p
  }
  // 沿第三人称视线回缩相机，兼顾身后的墙、树干、山坡和低处地面。
  function cameraLimit(at,delta){
    const count=Math.max(1,Math.ceil(Math.hypot(delta.x,delta.y,delta.z)/(.12*scale)))
    for(let i=1;i<=count;i++){
      const t=i/count,x=at.x+delta.x*t,z=at.z+delta.z*t
      if(blocked(x,z)||groundY(x,z)+.18*scale>at.y+delta.y*t)return (i-1)/count
    }
    return 1
  }
  return {scale,stand,elevation,advance,cameraLimit,blocked}
}
