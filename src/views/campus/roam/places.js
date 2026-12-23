import { bearing, nearStreet } from '../navigation/streets.js'
import { gatePoint } from './ground.js'

// 所有落脚点都用场景坐标。南山走正门铺装区，其他校区从模型内的可行走道路开始。
export function stopsFor(campus,narrow=false){
  const n=campus.nodes
  if(campus.wings)return [
    ['gate','南山正门',gatePoint(narrow?-29.6:-20,6.6),gatePoint(90,6.6)],
    ['crossing','寅初路口',n.crossing,n.library],
    ['library','图书馆南山分馆',n.library,n.crossing],
    ['lake','阳明湖',n.lake,[n.lake[0]-50,n.lake[1]+15]],
    ['field','田径场',n.field,campus.track],
    ['sports','景岳路',n.sports,n.stadium],
    ['food','南山食堂',n.food,[n.food[0]-40,n.food[1]+10]],
    ['dorm','学生公寓',n.dorm,n.stadiumEnd],
    ['newlyBuilt','秀松书院',n.newlyBuilt,n.stairs],
    ['wenlan','文澜书院',n.wenlan,n.terrace],
    ['northGate','文渊路入口',n.northGate,n.northBend],
    ['westGate','常禧路出口',n.westGate,n.westJct]
  ]
  const start=campus.key==='hexi'?[[210.322,474.218],n.field]:
    campus.key==='hedong'?[[970.001,464.766],n.east]:[[535,648],[535,502]]
  return [['gate','漫游起点',...start]]
}

// 从选中的道路开始漫游。校外街道送到相邻校门，规划路只在图上展示。
export function streetStart(road,ground){
  if(!road||road.type==='planned')return null
  if(road.type==='city'){
    if(road.name==='常禧路')return 'westGate'
    if(road.name==='文渊路')return 'northGate'
    return 'gate'
  }
  if(road.name==='南山校门')return 'gate'
  const [x,z]=road.at
  const distance=({a,b})=>Math.hypot(x-(a[0]+b[0])/2,z-(a[1]+b[1])/2)
  // 优先使用高亮处最近一段的中点，避免路口恰好落在两条不同街道上。
  for(const {a,b} of road.segments.slice().sort((a,b)=>distance(a)-distance(b))){
    const pt=[(a[0]+b[0])/2,(a[1]+b[1])/2]
    if(ground.stand(...pt))return ['street',road.name,pt,b]
  }
  return null
}

// 前、右两个分量归一化，斜走与直行同速。
export function motionVector(yaw,forward,right){
  const length=Math.max(1,Math.hypot(forward,right)),s=Math.sin(yaw),c=Math.cos(yaw)
  return [(s*forward+c*right)/length,(-c*forward+s*right)/length]
}

export function facing(from,to){
  return bearing(to[0]-from[0],to[1]-from[1])*Math.PI/180
}

// 按路面宽度与距离展示最近道路，靠近校门时同时给出门外相接的街名。
export function streetHere(campus,roads,p,scale){
  const near=nearStreet(roads,p.x,p.z)
  if(!near)return {name:campus.name+'校区',note:'校园示意图'}
  const outside=roads.filter(r=>r.type==='city'||r.type==='planned')
  const city=nearStreet(outside,p.x,p.z)
  const off=near.edge/scale>5
  const name=near.name==='南山校门'?'南山正门':near.name
  const extra=off?'附近':near.type==='path'&&near.name!=='南山校门'?' · 导览':''
  const note=city&&city.name!==near.name&&city.distance/scale<55?'邻近 '+city.name:
    off?'距路约 '+Math.round(near.distance/scale)+' 米':near.type==='city'?'校外街道':'南山校区'
  return {name:name+extra,note}
}
