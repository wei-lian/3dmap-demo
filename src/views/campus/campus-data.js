import descriptions from './campuses.json' with {type:'json'}
import operations from './operations.json' with {type:'json'}
import atlas from './guide-data.json' with {type:'json'}
import kitSizes from './kit-sizes.json' with {type:'json'}
import { nanshanLayout } from './nanshan/layout.js'

export const campusNames=Object.fromEntries(Object.entries(descriptions).map(([key,c])=>[key,c.name]))
export const {hourly,floorHeight}=operations
export const {characters,itineraries,width:roadWidth}=atlas
export const modes={normal:'普通路线',scenic:'景观路线',visit:'参观路线'}

// 缺少校内底图的三个片区分别建立示意道路、建筑与地景，不使用地理坐标导航。
function sketch(key) {
  const [x,y,g]={
    lanting:[-43,45,171],shangyu:[0,-31,1010],songliuling:[65,20,695]
  }[key]
  const buildings=[
    [664+x,389,163,80],[563+x,205+y,143,63],[784+x,194+y,157,60],
    [858,620+y,141,77],[660,623+y,136,66],[370+x,400,142,79],
    [853+x,393,145,72],[340+x,205+y,136,67]
  ]
  const nodes={gate:[g,754],lake:[410,510],hill:[205,281+y],food:[660,524],dorm:[858,524],hall:[370+x,300+y],
    west:[340+x,297+y],lab:[563+x,289+y],class:[784+x,287+y],east:[885+x,492],library:[664+x,490],
    field:[217,511],a:[535,502],b:[1056,295+y],c:[1058,511],d:[979,754],e:[562,754],f:[535,707],i:[217,741]}
  const links=g===171?'field i gate e d c':g===1010?'field i e d gate c':'field i e gate d c'
  return {buildings,nodes,track:[207,413,106,139],
    ways:['hill west hall lab class b c east library a lake field hill','lab a f e','a food dorm c',links]}
}

// 人员、电量分解到楼层和设备，建筑与园区指标只做求和，避免独立模拟造成不一致。
function block(profile,place,box,campus,index) {
  const [x,center,w,d]=box
  const floors=profile.floors, factor=1-index*.056
  const levels=Array.from({length:floors},(_,i)=>{
    const floor=i+1,weight=1+(i-(floors-1)/2)*.09
    const devices=operations.positions.map(([px,pz],slot)=>{
      const sensor=operations.sensors[(i*3+slot)%operations.sensors.length]
      const fault=profile.alert
      const state=fault && fault[0]===floor && fault[1]===slot?fault[2]:'在线'
      return {...sensor,id:[campus,place.id,floor,slot+1].join('-').toUpperCase(),floor,state,
        building:place.id,x:w*px,z:d*pz,kwh:Math.round(profile.kwh*factor*weight/floors*(slot ? .58 : .42))}
    })
    return {floor,devices,people:Math.round(profile.people*factor*weight/floors)}
  })
  return {...place,type:profile.type,x,center,w,d,floors,levels,height:floors*floorHeight,devices:levels.flatMap(f=>f.devices)}
}

// 统计当前范围的在线、预警和离线三种互斥状态，以设备累计读数计算当日用电量。
export function summarize(levels,tick=0) {
  const devices=levels.flatMap(f=>f.devices)
  const count=state=>devices.filter(d=>d.state===state).length
  const people=levels.reduce((sum,f)=>sum+Math.round(f.people*(1+.05*Math.sin(tick*.6+f.floor))),0)
  const kwh=devices.reduce((sum,d)=>sum+d.kwh,0)
  const online=count('在线'),alerts=count('预警'),offline=count('离线')
  return {devices,people,kwh,online,alerts,offline,rate:(100*online/devices.length).toFixed(1),
    status:offline?'离线':alerts?'预警':'正常'}
}
export function reading(d,tick) {
  if(d.state==='离线')return '暂无读数'
  return ((d.state==='预警'?d.alarm:d.base)+Math.sin(tick+d.floor)*1.5).toFixed(1)+' '+d.unit
}

export function getCampus(input){
  const key=Object.hasOwn(descriptions,input)?input:'nanshan'
  const data=descriptions[key]
  const layout=key==='nanshan'?{...data,...nanshanLayout()}:data.nodes?data:{...data,...sketch(key)}
  const sites=atlas.points.map(([id,category,style,intro],i)=>{
    const [x,z]=layout.nodes[id],name=layout.details?.[id][0]??layout.names[i]
    const group=layout.wings && ['hall','east','west'].includes(id)?'教学':category
    return {id,name,category:group,style,x,z,story:layout.details?.[id][1]??name+' · '+intro}
  })
  for (const [id,name,category,story,tour,number,alias] of layout.additions??[]) {
    const [x,z]=layout.nodes[id]
    const wing=number && layout.wings.find(v=>v.id===id&&v.kind!=='annex')
    sites.push({id,name,category,x,z,story,wing,number,alias,profile:{hours:'以现场公告为准',stay:'5 分钟',tip:story,tour}})
  }
  const places=Object.fromEntries(sites.map(p=>[p.id,p]))
  const buildings=operations.profiles.map((profile,i)=>block(profile,places[profile.id],layout.buildings[i],key,Object.keys(descriptions).indexOf(key)))
  // 真实楼壳与模拟剖面分别定标。保留业务主键、设备分层和楼层切换。
  if (layout.wings) for (const b of buildings) {
    const [w,d]=kitSizes[b.id]
    if(['hall','west'].includes(b.id))b.type='公共教学'
    b.section={w,d,height:b.height}
    b.wings=layout.wings.filter(v=>v.id===b.id)
    b.height=Math.max(...b.wings.map(v=>v.h+v.base))
  }
  const edges=layout.ways.flatMap(way=>{
    const ids=way.split(' ')
    return ids.slice(1).map((b,i)=>[ids[i],b])
  })
  const campus={...layout,key,places,sites,buildings,edges,extras:layout.extras||[]}
  if(layout.wings)campus.tours={...itineraries,
    service:{name:'生活服务',stops:['gate','sports','apt7','food','apt12','gate']}}
  validateCampus(campus)
  campus.streets=edges.map(pair=>pair.map(id=>campus.nodes[id]))
  return campus
}

// 空间和业务标识必须可关联。错误数据在创建模型之前拦截。
export function validateCampus({sites,buildings,nodes,edges,tours=itineraries}) {
  const ids=new Set()
  for(const p of sites) {
    if (!p.id || !p.name || ids.has(p.id) || !nodes[p.id]) throw Error('地点数据无效：'+p.id)
    ids.add(p.id)
  }
  for(const [x,z] of Object.values(nodes)){
    if(!Number.isFinite(x)||!Number.isFinite(z)||x<0||x>1200||z<0||z>820)throw Error('路网坐标越界')
  }
  const connected=new Set(['gate'])
  for(const [a,b] of edges) {
    if(!nodes[a]||!nodes[b]||String(nodes[a])===String(nodes[b]))throw Error('道路无效：'+a+' '+b)
  }
  for(let i=0;i<edges.length;i++)for(const [a,b] of edges){
    if(connected.has(a)||connected.has(b)){connected.add(a);connected.add(b)}
  }
  for(const id of [...ids,...Object.values(tours).flatMap(i=>i.stops)])if(!connected.has(id)||!ids.has(id))throw Error('站点无法到达：'+id)
  const unique=new Set()
  for(const b of buildings){
    if(!ids.has(b.id)||unique.has(b.id)||b.levels.length!==b.floors||!(b.w>0&&b.d>0&&b.x>=b.w/2&&b.x+b.w/2<=1200&&b.center>=b.d/2&&b.center+b.d/2<=820))throw Error('建筑数据无效：'+b.id)
    unique.add(b.id)
    for(const f of b.levels)for(const d of f.devices){
      if(!d.id||unique.has(d.id)||d.building!==b.id||d.floor!==f.floor||!(d.floor>=1&&d.floor<=b.floors)||
        !['在线','预警','离线'].includes(d.state)||!(Math.abs(d.x)<b.w/2&&Math.abs(d.z)<b.d/2))throw Error('设备数据无效：'+d.id)
      unique.add(d.id)
    }
  }
}
