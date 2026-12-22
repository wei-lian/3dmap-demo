import { offset, point, unit, wings } from './buildings.js'

// 道路标高 1.725。基础略埋于草坪，湖面与路面之间留出驳岸。
// 南端溪流与外围水湾共用校界上的两个端点。
export const streamMouth=[[-250.1,715.4],[-258.5,709]]
export const turf = 1.43
export const humanScale = .195
export const siteGroups = ['academic','residential','pavilions','grounds','track','sports_center']

// 地面分区沿建筑长轴铺开。附属铺地同时提供给手绘图、Blender 和网页。
export function hardscape() {
  const areas=[]
  function pave(x,z,w,d,angle=0,finish='path') {
    const [u,v]=point(x,z)
    areas.push({x:u,z:v,w:w*unit,d:d*unit,angle,finish})
  }
  for (const v of wings) {
    if (v.base || v.id==='hall') continue
    areas.push({x:v.x,z:v.z,w:v.w+4.4,d:v.d+5,angle:v.angle,finish:'stone'})
  }
  // 入口朝城南大道，中央铺装与弧廊垂直。背面有两座教学楼之间的集散场。
  pave(155,-30,105,19,-45,'plaza')
  pave(178,-55,25,22,-45,'plaza')
  pave(116,25,34,46,0,'plaza')
  pave(127,49,22,61,-45,'plaza')
  pave(73,66,44,35,0,'stone')
  pave(59,-47,85,5)
  pave(11,-51,6,112)
  pave(36,-92,27,5,0,'stone')
  pave(-351,-84,144,22,0,'stone')
  pave(-247,-32,24,57,0,'plaza')
  pave(-254,45,11,92)
  pave(-359,45,9,88)
  for(const z of [-7,47,91]) pave(-356,z,191,4.2)
  for(const z of [390,432,472]) pave(141,z,232,4.5)
  pave(110,417,18,145,0,'plaza')
  pave(-11,442,27,169,0,'plaza')
  pave(106,550,17,124,0,'plaza')
  pave(159,582,76,5)
  pave(-78,744,14,102,15,'plaza')
  for(const z of [720,757]) pave(-80,z,184,5.5,15)
  return areas
}

// 梯形门廊按实际分段旋转，绿化、路灯和家具都需避让。
export function siteClearance(campus) {
  const boxes = [...campus.wings,...campus.aprons].map(({x,z,w,d,angle})=>{
    const a=angle*Math.PI/180
    return {x,z,w:w/2,d:d/2,c:Math.cos(a),s:Math.sin(a)}
  })
  for(const [x,z,w,d] of [campus.track,campus.courts]) boxes.push({x,z,w:w/2,d:d/2,c:1,s:0})
  return (x,z)=>{
    let dist=Infinity
    for(const b of boxes){
      const dx=x-b.x,dz=z-b.z
      const a=Math.abs(dx*b.c+dz*b.s)-b.w
      if(a>=dist) continue
      const v=Math.max(a,Math.abs(dz*b.c-dx*b.s)-b.d)
      if(v<dist)dist=v
    }
    return dist
  }
}

// 体育中心东侧航拍中，两个网球场和两个五人制球场的球网或中线与篮球场垂直。
// 平台坐标为局部米制，最后一项为顶面标高。两端看台和中央雨棚另绘。
export const terraces=[
  [145,236,12,184,12.04], [166.25,168,30.5,48,12.04],
  [166.25,257,30.5,47,12.04], [205.5,238.5,48,4,12.04],
  [207,190.95,45,91.1,11.21], [166,304,30,47,12.54],
  [209,288.25,78,76.5,6.89]
]
export const pitches = [
  ...[163,184,205,226].map(z=>['basketball',207,z,33,19,11.21]),
  ['tennis',160,166,17,34,12.04],['tennis',160,261,17,34,12.04],
  ['football',191,296,34,54,6.89],['football',228,296,34,54,6.89]
].map(([game,x,z,w,d,level])=>{
  const [u,v]=point(x,z)
  return {game,x:u,z:v,w:w*unit,d:d*unit,level}
})

// 短桥起终点落在两岸，走向顺应相交道路。
export const bridges = [
  [-27,0,25,11,0],[-126,0,15,11,0],[-46,-75,25,5,-23],[-119,190,15,4.7,86],[-20,561,37,10,113],
  [-128,-59,15,5.6,30],[-118,93,17,5.6,119]
].map(([x,z,w,d,angle])=>{
  const [a,b]=point(x,z)
  return {x:a,z:b,w:w*unit,d:d*unit,angle}
})

// 正门前的红叶绿篱沿路缘转弯。两种地图使用同一组中心线、宽度和高度。
export const entryBeds = [-1,0,1].map(side=>{
  const row=[]
  for(let j=0;j<=32;j++){
    const t=j/32
    if(!side)row.push([-15+36*t,-1.27*Math.cos(t*3.67)+.1,.96+.21*Math.sin(6*t),.78])
    else row.push([-21+45*t,side*(13.85+2.47*Math.cos(6*t+.47*side)),3.17+.83*Math.cos(t*7),.83+.09*Math.sin(j)])
  }
  return row
})

// 沿弧形内院的两条边种植行道树，中间保留校名和门洞视线。
export function entryPlanting(plant) {
  for (const side of [-1,1]) for(let i=0;i<6;i++){
    const [x,z]=offset(167,-42,135,-5+i*7.4,side*(18+Math.sin(i*.75)*4))
    plant(...point(x,z),8.2+(i%3)*1.58,false)
    if(i<5){
      const [a,b]=offset(167,-42,135,i*6.6,side*(34.2+Math.cos(i*.76)*3))
      plant(...point(a,b),10.4+(i%3)*1.64,false)
    }
  }
}
