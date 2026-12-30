// 行车小地图和车道共用米制坐标。工作线程只传轮廓，浏览器在切换路线时计算一次构图。
const point=(x,z)=>Number(x.toFixed(2))+','+Number(z.toFixed(2))
const polygon=ring=>'M'+ring.map(([x,z])=>point(x,z)).join('L')+'Z'

export function roadDrawing(plan) {
  function lines(segments) {
    const groups=new Map()
    for(const {half,ax,az,bx,bz} of segments) {
      const width=2*half
      groups.set(width,(groups.get(width)||'')+'M'+point(ax,az)+'L'+point(bx,bz))
    }
    return [...groups].map(([width,d])=>({width,d}))
  }
  return {
    streets:lines(plan.streets),
    canals:lines(plan.streams),
    water:plan.water.flat().map(polygon).join(''),
    blocks:plan.sites.map(site=>polygon(site.ring)).join('')+(plan.lanes||[]).map(polygon).join(''),
    shops:(plan.storefronts||[]).map(polygon).join('')
  }
}

export function routeWindow(points) {
  const xs=points.map(p=>p[0]),zs=points.map(p=>p[1])
  const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...zs),bottom=Math.max(...zs)
  const scale=Math.min(190/Math.max(1,right-left),62/Math.max(1,bottom-top))
  const x=125-(left+right)*.5*scale,y=55.5-(top+bottom)*.5*scale
  const project=([u,v])=>[x+u*scale,y+v*scale]
  const [endX,endY]=project(points.at(-1))
  return {project,endX,endY,transform:'translate('+x+' '+y+') scale('+scale+')',
    path:points.map(p=>point(...project(p))).join(' ')}
}
