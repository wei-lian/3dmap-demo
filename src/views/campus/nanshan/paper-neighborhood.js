import { blend, streetside } from '../district-layout.js'
import { project } from '../paths.js'
import { neighborhood, streetWidth } from './neighborhood.js'
import { shape, stroke } from './paper-architecture.js'

// 只画校外近景的屋檐、墙面与窗带。按街坊实际方向投影，远处仍沿用画布图集。
function house({site,floors},index){
  const height=3.2*floors
  function p([x,z],level) {
    const q=project(x,z,level)
    return [q.x,q.z]
  }
  const wall=[],windows=[]
  for(let i=0;i<4;i++){
    const a=site[i],b=site[(i+1)%4]
    const from=p(a,0),to=p(b,0)
    if(from[0]<=to[0])continue
    wall.push(shape([from,to,p(b,height),p(a,height)]))
    for(let j=0;j<floors;j++){
      const y=(j+.56)*height/floors
      windows.push(stroke([p(blend(a,b,.07),y),p(blend(a,b,.93),y)]))
    }
  }
  const top=site.map(pt=>p(pt,height))
  const left=blend(site[0],site[3],.5),right=blend(site[1],site[2],.5)
  const ridge=floors<4?[p(blend(left,right,.11),height+3.3),p(blend(left,right,.89),height+3.3)]
    :[p(blend(left,right,.18),height+.4),p(blend(left,right,.64),height+.4)]
  return {
    depth:p(blend(left,right,.5),0)[1],wall:wall.join(''),windows:windows.join(''),
    roof:shape(top),ridge:stroke(ridge),
    color:floors>3?'#9caeab':['#68777b','#aa7a58','#677876','#7c7974'][index%4]
  }
}

export function drawNeighborhood(){
  const {rows,surfaces,cars,trees}=neighborhood()
  const batches=new Map()
  for (const item of surfaces.sort((a,b)=>a.y-b.y)) {
    const {ink,kind,site}=item
    const k=kind+item.y
    if(!batches.has(k))batches.set(k,{ink,kind,d:''})
    batches.get(k).d+=shape(site)
  }
  const roads=new Map()
  for(const route of streetside)for(let i=1;i<route.length;i++){
    const w=streetWidth(route,i)
    roads.set(w,(roads.get(w)||'')+stroke(route.slice(i-1,i+1)))
  }
  return {
    surfaces:[...batches.values()],rows:rows.map(house).sort((a,b)=>a.depth-b.depth),
    cars:cars.map(c=>({d:shape(c.site),paint:c.paint})),trees,
    roads:[...roads].map(([width,d])=>({width,d})).sort((a,b)=>a.width-b.width)
  }
}
