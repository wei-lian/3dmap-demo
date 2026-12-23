import { gatePoint } from './ground.js'
import { unit, gateArc } from '../nanshan/buildings.js'
import { turf } from '../nanshan/grounds.js'

// 短段使用与校区铺装相同的局部坐标，折返两端各为半径 0.8 的半圆。
const shortSegments=[
  [3,-1,24,32],[3,1,24,32],[4,-1,38,47],[5,-1,28,41],
  [19,1,13,20],[20,1,13,30],[26,-1,13,37],[35,-1,13,31],
  [35,1,13,31],[46,-1,13,27],[49,-1,25,35],[52,-1,13,26]
]
function shortPath(campus,[index,side,start,end]){
  const [[x,z],[u,v]]=campus.streets[index]
  const length=Math.hypot(u-x,v-z),dx=(u-x)/length,dz=(v-z)/length
  return {index,side,start,end,offset:side*(campus.roadInfo[index].width/2+2.15),
    angle:-Math.atan2(dz,dx),point:(s,t)=>[x+s*dx-t*dz,z+s*dz+t*dx],y:1.87+.012*(index%11)}
}
const gate=(a,b,d,h)=>({start:a*unit,end:b*unit,offset:d*unit,y:turf+h*unit,
  angle:-gateArc.axis*Math.PI/180,point:(u,v)=>gatePoint(u/unit,v/unit)})
const dorm=(start,end,z,y)=>({start,end,offset:0,y,angle:0,point:(s,t)=>[s,z+t]})

export function extraWalks(walkways,campus){
  const ways=[gate(-16,21.5,-8.32,.426),gate(-16,21.5,8.32,.426),
    walkways.find(w=>w.index===39&&w.side===1)].filter(Boolean)
  if(!campus?.wings)return ways
  // 主场景已有 15 东侧和 58、75 西侧的第一段。39、40 西侧紧邻体育中心台基。
  const long=walkways.filter(w=>{
    if([39,15].includes(w.index)||w.index===40&&w.side<0)return false
    return !([58,75].includes(w.index)&&w.side<0&&w.start<65)
  })
  return [...ways,gate(35,47,16.8,.41),gate(35,57,-14,.41),
    ...long,...shortSegments.map(s=>shortPath(campus,s)),
    dorm(783,843,488.1,1.5132),dorm(712,763,521.28,1.5143)]
}

// 同一时钟驱动近远两套人物。停下时累计里程不变，站稳以后再招手。
export function cadence(i,time){
  const cycle=32+(i*11)%17
  const t=time+(i*2.39)%cycle
  const rest=i%3===0?3.7:0
  const local=t%cycle
  const elapsed=Math.floor(t/cycle)*(cycle-rest)+Math.min(local,cycle-rest)
  return {elapsed,waiting:local>=cycle-rest,gesture:local-(cycle-rest)-.48}
}
