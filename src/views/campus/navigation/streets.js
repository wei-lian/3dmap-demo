import { streetside, blend, distance } from '../district-layout.js'
import { project } from '../paths.js'

// 方位角以正北为 0，顺时针为正。场景 x 轴朝东，z 轴朝南。
const degrees=180/Math.PI
export const bearing=(dx,dz)=>(Math.atan2(dx,-dz)*degrees+360)%360
export const headingName=angle=>['北','东北','东','东南','南','西南','西','西北'][Math.round((angle%360+360)/45)%8]
export const compassDirections=['北','东','南','西']
const origin=project(0,0)
export const paperDirections=[[0,-1],[1,0],[0,1],[-1,0]].map(pair=>{
  const p=project(...pair)
  return bearing(p.x-origin.x,p.z-origin.z)
})

// 来源与路段范围见文档。公示中的规划道路保留前缀，校内非正式的引导名称单独归类。
export const roadTypes={campus:'校内主路',city:'周边街道',planned:'规划道路',path:'导览名称'}
const routes=[
  ['城南大道','city','东北 · 南山正门外', [...streetside[1].slice().reverse(),...streetside[0].slice(2,4)]],
  ['常禧路','city','西侧 · 西门外', [...streetside[4].slice().reverse(),...streetside[3].slice(2,8)]],
  ['南山路','city','正门对侧 · 向东北',streetside[12].slice(0,3)],
  ['文渊路','city','北侧 · 文渊路入口',streetside[2]],
  ['坡塘路','planned','东侧 · 体育中心外',streetside[5].slice(0,4)],
  ['镜湖路','planned','南侧 · 文澜书院以北',streetside[6]]
]
const main={
  寅初路:'东西向 · 连接图书馆与正门',
  元培南路:'南北向 · 沿阳明湖东岸',
  景岳路:'南北向 · 经财贞楼与体育中心'
}

// 起终点的相对方位只描述这一段的走向，不作为车辆通行方向。
export function segmentCourse(campus,index){
  const pair=campus.streets[index]
  if(!pair||!campus.roadInfo?.[index])return null
  const [[x,z],[u,v]]=pair
  const angle=bearing(u-x,v-z)
  return {
    type:main[campus.roadInfo[index].name]?roadTypes.campus:roadTypes.path,
    axis:headingName(angle+180)+' ↔ '+headingName(angle)
  }
}

// 一条路可能包含多段甚至分叉，保留原始索引供点击、检索和步行定位复用。
export function streetIndex(campus){
  if(!campus.wings)return []
  const table=new Map()
  function add(name,type,tip,a,b,index=-1,width=0){
    if(!table.has(name))table.set(name,{name,type,tip,segments:[],title:(type==='planned'?'规划':'')+name})
    const street=table.get(name)
    const length=distance(a,b)
    if(length>0)street.segments.push({a,b,index,width,length})
  }
  campus.roadInfo.forEach(({name,width},i)=>{
    const info=main[name]
    add(name,info?'campus':'path',info||'校内步行导览用名',...campus.streets[i],i,width)
  })
  for(const [name,type,tip,line] of routes){
    for(let i=1;i<line.length;i++)add(name,type,tip,line[i-1],line[i])
  }
  const order=Object.keys(roadTypes)
  return [...table.values()].sort((a,b)=>order.indexOf(a.type)-order.indexOf(b.type)).map(road=>{
    const segments=road.segments
    const longest=segments.reduce((a,b)=>a.length>=b.length?a:b)
    const mid=blend(longest.a,longest.b,.5)
    // 跨校区长路优先落到实际校门或路口，避免把相机送到配景的边缘。
    const at=({城南大道:streetside[0][1],常禧路:streetside[3][1],寅初路:campus.nodes.hill,
      元培南路:campus.nodes.lake,景岳路:campus.nodes.stadium})[road.name]||mid
    return {...road,at}
  })
}

// 以路面边缘为依据寻找最近路段。返回实际中心线距离，远离路面时显示“附近”。
export function nearStreet(roads,x,z){
  let best,score=Infinity
  for(const road of roads)for(const {a,b,length,width,index} of road.segments){
    const dx=b[0]-a[0],dz=b[1]-a[1]
    const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(length*length)))
    const d=Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t)
    const key=d-width*.5
    if(key<score){
      score=key
      best={name:road.title,distance:d,edge:key,type:road.type,index}
    }
  }
  return best
}

export function matchStreets(roads,query){
  const term=query.trim().replace('文湖','文渊')
  return roads.filter(r=>r.title.includes(term))
}
