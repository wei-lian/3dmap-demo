import { sites,places,streets,routes,tour } from './campus-data.js'

const graph = new Map()
// 把道路端点、交叉口与所有站点切成相邻路段，两个视图共用此路网。
function node(x,z) {
  const key = x+','+z
  if (!graph.has(key)) graph.set(key,{x,z,edges:new Map()})
  return graph.get(key)
}
for(const [[x,z],[u,v]] of streets) {
  node(x,z); node(u,v)
  if(x===u) for (const [[a,b],[c,d]] of streets) {
    if(b===d && x>=a && x<=c && b>=z && b<=v) node(x,b)
  }
}
for(const p of sites) node(p.x,p.z).site=p.id
for(const [[x,z],[u,v]] of streets) {
  const line=[...graph.values()].filter(p=>p.x>=x && p.x<=u && p.z>=z && p.z<=v).sort((a,b)=>a.x-b.x || a.z-b.z)
  line.slice(1).forEach((p,i)=>{
    const q=line[i], distance=Math.hypot(p.x-q.x,p.z-q.z)
    p.edges.set(q,distance); q.edges.set(p,distance)
  })
}
const waypoint=id=>node(places[id].x,places[id].z)

// Dijkstra 仅在实际道路上连接指定的相邻站点。
function connect(a,b) {
  const start=waypoint(a), end=waypoint(b), pending=new Set(graph.values())
  const costs=new Map([[start,0]]), prev=new Map()
  while(pending.size) {
    const next=[...pending].filter(p=>costs.has(p)).sort((p,q)=>costs.get(p)-costs.get(q))[0]
    if (!next) throw Error('道路不连通：'+a+' → '+b)
    if(next===end) break
    pending.delete(next)
    for (const [p,d] of next.edges) {
      const sum=costs.get(next)+d
      if(sum<(costs.get(p)??Infinity)) { costs.set(p,sum); prev.set(p,next) }
    }
  }
  const path=[end]
  while(path[0]!==start) path.unshift(prev.get(path[0]))
  return path
}
for(const p of sites) connect('gate',p.id)

// 预设线路支持反向截取；全程导览单独返回南门。
export function plan(start,end,kind) {
  if(!places[start] || !places[end] || (start===end && kind!=='tour')) throw Error('请选择不同的起点和终点')
  let stops=[start,end]
  if(kind==='tour') stops=tour
  else if(kind!=='normal') {
    const line=routes[kind].stops, a=line.indexOf(start), b=line.indexOf(end)
    stops=a<b ? line.slice(a,b+1) : line.slice(b,a+1).reverse()
  }
  const points=[], visits=[]
  let distance=0
  // 路线跨越终点门前时直接结束，避免绕一圈重复到达。
  itinerary: for(let i=1;i<stops.length;i++){
    const segment=connect(stops[i-1],stops[i])
    for(const p of segment.slice(i===1 ? 0 : 1)){
      const last=points.at(-1)
      if(last) distance+=Math.hypot(p.x-last.x,p.z-last.z)
      const point={x:p.x,z:p.z,distance,site:p.site}
      points.push(point)
      if(p.site) visits.push(point)
      if(kind!=='tour' && p.site===end)break itinerary
    }
  }
  return {points,visits,distance,meters:Math.round(distance*.65)}
}

// 用累计路程插值，转弯时朝向与下一条边同步。
export function locate(route,distance) {
  const pts=route.points
  const b=pts.find(p=>p.distance>distance) || pts.at(-1), a=pts[pts.indexOf(b)-1]
  const t=(distance-a.distance)/(b.distance-a.distance)
  return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,dx:Math.sign(b.x-a.x),dz:Math.sign(b.z-a.z)}
}
