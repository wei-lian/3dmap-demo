import { plan } from '../paths.js'
import { gatePoint } from './ground.js'
import { facing } from './places.js'

const gap=([x,z],[a,b])=>Math.hypot(x-a,z-b)
const between=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
const clamp=t=>Math.min(1,Math.max(0,t))
function project(p,a,b){
  const dx=b[0]-a[0],dz=b[1]-a[1]
  return between(a,b,clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)))
}

// 将校区路网变成可通行的折线。门廊绕开中央花坛，宽路优先走路侧，窄路逐段试走。
// 路网只在首次选目的地时生成，同一校区的所有漫游共用，动态起点单独接入。
const cache=new WeakMap()
export function walkNetwork(campus,ground){
  if(cache.has(ground))return cache.get(ground)
  const nodes={...campus.nodes},edges=[],scale=ground.scale
  if(campus.wings)nodes.vestibule=gatePoint(8,6.6)
  function clear(a,b){
    const n=Math.ceil(gap(a,b)/(.12*scale))
    for(let i=0;i<=n;i++)if(!ground.stand(...between(a,b,i/(n||1))))return false
    return true
  }
  function valid(line){
    return line.every((p,i)=>!i||clear(line[i-1],p))
  }
  function lane(a,b,i){
    const w=campus.roadInfo?.[i]?.width||0,d=gap(a,b)
    if(campus.wings&&i===37)return [a,gatePoint(-29.6,6.6),b]
    if(campus.wings&&i===38)return [a,gatePoint(44,6.6),b]
    const offset=(s,t)=>[a[0]+(b[0]-a[0])*t-(b[1]-a[1])*s/d,a[1]+(b[1]-a[1])*t+(b[0]-a[0])*s/d]
    function bent(s){
      const f=Math.min(.32,Math.max(3*scale,Math.abs(s)*2.65)/d)
      return [a,offset(s,f),offset(s,1-f),b]
    }
    if(w>5*scale&&d>32*scale){
      for(const side of [1,-1]){
        const variant=bent(side*(w*.5+1.46*scale))
        if(valid(variant))return variant
      }
    }
    if(clear(a,b))return [a,b]
    // 树池或路牌恰在路中时，在路幅范围内尝试绕行，封闭路段不参与寻路。
    for(const side of [1,-1,1.8,-1.8]){
      const variant=bent(side*scale)
      if(valid(variant))return variant
    }
    return null
  }
  const omitted=[]
  campus.edges.forEach(([a,b],i)=>{
    const line=lane(nodes[a],nodes[b],i)
    if(!line||((i===37||i===38)&&!valid(line))){omitted.push(i);return}
    let last=a
    line.slice(1,-1).forEach((p,k)=>{
      const id='_lane'+i+'_'+k
      nodes[id]=p
      edges.push([last,id])
      last=id
    })
    edges.push([last,b])
  })
  // 在可步行路网上补门前支路，原导览点仍用作经停。两座教学楼共用的内庭允许直接转向。
  const entries=new Map(),junctions=new Map()
  for(const [id,{line,also}] of Object.entries(campus.entries||{})){
    if(!valid(line)){omitted.push(id);continue}
    let last=id
    for(const p of line.slice(1)){
      const key=p.join(',')
      let next=junctions.get(key)
      if(!next){
        next='_court'+junctions.size
        junctions.set(key,next)
        nodes[next]=p
      }
      if(also&&last===id&&clear(nodes[also],p))edges.push([also,next])
      if(!edges.some(([a,b])=>a===last&&b===next))edges.push([last,next])
      last=next
    }
    entries.set(id,last)
  }
  const graph={...campus,scale:1/scale,nodes,edges}
  // 优先从脚下垂直接到最近的一条路。沿岸、楼角等遮挡处再试路口与邻近铺装。
  function join(start){
    const options=[]
    for(const [a,b] of edges){
      const q=project(start,nodes[a],nodes[b])
      options.push({q,a,b,d:gap(start,q)})
    }
    for(const [a,q] of Object.entries(nodes))options.push({q,a,d:gap(start,q)})
    options.sort((a,b)=>a.d-b.d)
    for(const item of options){
      if(clear(start,item.q))return {...item,path:[]}
    }
    // 从手动探索进入的凹角绕出。限制搜索半径、节点数及每步跨距。
    const dirs=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]
    const queue=[{x:0,z:0,q:start,path:[]}],seen=new Set(['0,0'])
    for(let i=0;i<Math.min(450,queue.length);i++){
      const {x,z,q,path}=queue[i]
      for(const [dx,dz] of dirs){
        const u=x+dx,v=z+dz,key=u+','+v
        if(seen.has(key))continue
        const p=[start[0]+u*scale*1.2,start[1]+v*scale*1.2]
        if(!clear(q,p))continue
        seen.add(key)
        const next=[...path,p]
        for(const item of options.slice(0,6))if(clear(p,item.q))return {...item,path:next}
        queue.push({x:u,z:v,q:p,path:next})
      }
    }
  }
  const result={graph,clear,join,omitted,entries}
  cache.set(ground,result)
  return result
}

// 手绘路线经过门区的绿化带时，落在同一路段最近的铺装上。无效的外部坐标直接拒绝。
export function routeOrigin(campus,ground,at){
  if(!Array.isArray(at)||at.length!==2||!at.every(Number.isFinite))return null
  const here=ground.stand(...at)
  if(here)return here
  const onMap=campus.edges.some(([i,j])=>gap(at,project(at,campus.nodes[i],campus.nodes[j]))<.01)
  if(!onMap)return null
  let nearest=9*ground.scale,candidate=null
  const {graph}=walkNetwork(campus,ground)
  for(const [a,b] of graph.edges){
    const foot=project(at,graph.nodes[a],graph.nodes[b])
    const d=gap(at,foot)
    if(d>=nearest)continue
    const p=ground.stand(...foot)
    if(p){nearest=d;candidate=p}
  }
  return candidate
}

// 角色可以在任意合法位置开始、换目的地。不会为了让寻路成功把人移动到最近路口。
export function walkRoute(campus,ground,from,via){
  const goals=Array.isArray(via)?via:[via]
  if(!goals.length||goals.some(id=>!Object.hasOwn(campus.places,id)||!Object.hasOwn(campus.nodes,id)))return null
  const start=[from.x,from.z],scale=ground.scale
  if(!start.every(Number.isFinite)||!ground.stand(...start))return null
  const {graph,clear,join,entries}=walkNetwork(campus,ground)
  const target=goals.at(-1)
  if(campus.entries?.[target]&&!entries.has(target))return null
  const stops=[...goals.slice(0,-1),entries.get(target)??target]
  const end=graph.nodes[stops.at(-1)]
  const path=[start]
  if(goals.length===1&&gap(start,end)<5*scale&&clear(start,end))path.push(end)
  else{
    const link=join(start)
    if(!link)return null
    const {q,a,b}=link
    path.push(...link.path,q)
    const origin=b?{x:q[0],z:q[1],edge:[a,b]}:null
    const ids=b?stops:[a,...stops]
    if(!stops.every(id=>gap(q,graph.nodes[id])<1e-6)){
      try{
        const line=plan(graph,ids,origin)
        for(const p of line.points.slice(1))path.push([p.x,p.z])
      }catch{return null}
    }
  }
  // 削掉接驳点的折返，避免角色先背对目标走一小截。不可跨过经停点。
  if(path.length>2&&goals.length===1&&gap(start,path[2])<10*scale&&clear(start,path[2]))path.splice(1,1)
  const points=[],lengths=[]
  let length=0
  for(const p of path){
    if(points.length){
      const d=gap(p,points.at(-1))
      if(d<1e-6)continue
      length+=d
    }
    points.push(p)
    lengths.push(length)
  }
  return {points,lengths,length,target,name:campus.places[target].name,scale}
}

export function arrivalHeading(campus,id){
  const entry=campus.entries?.[id]
  if(entry)return facing(entry.line.at(-1),entry.door)
  const node=campus.nodes[id],wing=campus.places[id]?.wing
  const building=campus.buildings.find(b=>b.id===id)
  const target=building?[building.x,building.center]:wing?[wing.x,wing.z]:
    ({gate:gatePoint(0,0),hall:gatePoint(0,0),field:campus.track,lake:[node[0]-50,node[1]+15],
      sports:campus.nodes.stadium})[id]
  return target&&gap(node,target)>.1?facing(node,target):null
}

// 距离只由实际脚步推进，状态与相机、模型加载及屏幕刷新率无关。
export function followRoute(route,ground){
  const {points,lengths,length,scale}=route
  let cursor=1,travel=0,status=length<1e-6?'arrived':'walking'
  function sample(ahead=0){
    const s=Math.min(length,travel+ahead*scale)
    let i=cursor
    while(i<points.length&&lengths[i]<s)i++
    if(i>=points.length)return points.at(-1)
    return between(points[i-1],points[i],(s-lengths[i-1])/(lengths[i]-lengths[i-1]))
  }
  function advance(p,step){
    if(status!=='walking')return p
    while(step>1e-9&&cursor<points.length){
      const to=points[cursor],dist=lengths[cursor]-travel
      const n=Math.min(step,dist),ratio=n/dist
      const dx=(to[0]-p.x)*ratio,dz=(to[1]-p.z)*ratio
      const next=ground.advance(p,dx,dz)
      if(Math.hypot(next.x-p.x-dx,next.z-p.z-dz)>1e-6){
        status='blocked'
        break
      }
      p=next
      travel+=n
      step-=n
      if(dist-n<1e-8){travel=lengths[cursor];cursor++}
    }
    if(cursor>=points.length)status='arrived'
    return p
  }
  function info(){
    const remain=Math.max(0,(length-travel)/scale)
    let turn='',until=0
    for(let i=cursor;i+1<points.length;i++){
      const angle=facing(points[i],points[i+1])-facing(points[i-1],points[i])
      const diff=Math.atan2(Math.sin(angle),Math.cos(angle))
      if(Math.abs(diff)<.63)continue
      until=Math.ceil((lengths[i]-travel)/scale)
      turn=Math.abs(diff)>2.65?'掉头':diff>0?'右转':'左转'
      break
    }
    return {name:route.name,id:route.target,status,turn,until,remain:Math.ceil(remain),
      progress:length?travel/length:1,line:points.slice(cursor)}
  }
  return {advance,sample,info,get status(){return status},
    toggle(){if(status==='walking'||status==='paused')status=status==='paused'?'walking':'paused'}}
}
