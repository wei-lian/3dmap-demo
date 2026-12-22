// 路网按节点 ID 建边，支持斜路和从某条边的中间继续起步。
export function plan(campus,stops,origin=null){
  const {places,scale}=campus
  const nodes={...campus.nodes},edges=campus.edges.slice()
  let ids=stops.slice()
  if(origin){
    if(!Number.isFinite(origin.x)||!Number.isFinite(origin.z)||!Array.isArray(origin.edge)||
        origin.edge.length!==2||!edges.some(([a,b])=>origin.edge.includes(a)&&origin.edge.includes(b))){
      throw Error('当前位置不在有效路段')
    }
    nodes.here=[origin.x,origin.z]
    edges.push(...origin.edge.map(id=>['here',id]))
    ids=['here',...ids]
  }
  if(ids.length<2||ids.some(id=>!Object.hasOwn(nodes,id)))throw Error('无效行程')
  const links=new Map(Object.keys(nodes).map(id=>[id,new Map()]))
  for(const [a,b] of edges){
    const dist=Math.hypot(nodes[a][0]-nodes[b][0],nodes[a][1]-nodes[b][1])
    links.get(a).set(b,dist)
    // 临时起点仅可出发，后续折返仍走原路，避免浮点误差让后续路段包含 here。
    if(a!=='here')links.get(b).set(a,dist)
  }
  // 逐段求最短路，保持自选或预设的经停顺序。
  function connect(start,end){
    const cost=new Map([[start,0]]),prev=new Map(),open=new Set([start])
    while(open.size){
      let id,nearest=Infinity
      for(const candidate of open){
        const estimate=cost.get(candidate)
        if(estimate<nearest){nearest=estimate;id=candidate}
      }
      if(id===end)break
      open.delete(id)
      for(const [next,len] of links.get(id)){
        const total=cost.get(id)+len
        if(total<(cost.get(next)??Infinity)){
          cost.set(next,total);prev.set(next,id);open.add(next)
        }
      }
    }
    if(!cost.has(end))throw Error('路网不连通')
    const segment=[]
    for(let id=end;id!==start;id=prev.get(id))segment.unshift(id)
    return segment
  }
  const ordered=[ids[0]]
  for(let i=1;i<ids.length;i++)ordered.push(...connect(ids[i-1],ids[i]))
  let distance=0
  const points=[],visits=[]
  for(const id of ordered){
    const [x,z]=nodes[id],last=points.at(-1)
    if(last){
      const step=Math.hypot(x-last.x,z-last.z)
      if(!step)points.pop()
      distance+=step
    }
    const p={x,z,id,site:places[id]?.id,distance}
    points.push(p)
    if(p.site)visits.push(p)
  }
  if(!distance)throw Error('已在目的地')
  return {points,visits,distance,origin,meters:Math.round(distance*scale)}
}

// 只按约定顺序核销途经点。途中起步时 stops 第一项仍是待访问站点。
export function continueRoute(stops,position,visited=[],origin=null){
  let index=origin?0:1
  for(const site of visited){
    if(index<stops.length-1&&stops[index]===site)index++
  }
  return {
    stops:[...(position.site?[position.site]:[]),...stops.slice(index)],
    origin:position.site?null:position
  }
}

// 到达当前终点后切换路线类型，优先选该类型的推荐地点，并避开刚完成的起终点。
export function nextDestination(sites,preferred,current,previousStart){
  const candidates=[...preferred,...sites.map(site=>site.id)]
  return candidates.find(id=>id!==current&&id!==previousStart)
    ??candidates.find(id=>id!==current)
}

// 朝向取自当前边，接力规划时继承原边的两个端点。
export function locate(route,travel){
  const pts=route.points,d=Math.min(route.distance,Math.max(0,travel))
  const b=pts.find(p=>p.distance>d)||pts.at(-1),a=pts[pts.indexOf(b)-1]
  const t=(d-a.distance)/(b.distance-a.distance)
  return {x:t===1?b.x:a.x+(b.x-a.x)*t,z:t===1?b.z:a.z+(b.z-a.z)*t,dx:b.x-a.x,dz:b.z-a.z,
    edge:a.id==='here'?route.origin.edge:[a.id,b.id],site:t===1?b.site:t===0?a.site:null}
}

// 以统一的轴测投影绘制建筑、人物与道路。高度在屏幕垂直方向单独投影。
export function project(x,z,height=0){
  return {x:600+(x-600)*.97-(z-410)*.31,z:437+(x-600)*.198+(z-410)*.73-height}
}
export const groundMatrix='matrix(.97 .198 -.31 .73 145.1 18.9)'
export function screenPosition(point){
  const dx=.97*point.dx-.31*point.dz,dz=.198*point.dx+.73*point.dz
  return {...project(point.x,point.z),dx:Math.abs(dx)>Math.abs(dz)*.64?Math.sign(dx):0,dz:Math.abs(dz)>Math.abs(dx)*.55?Math.sign(dz):0}
}
