import { project } from '../paths.js'
import { contains, randomStream } from '../district-layout.js'
import { point, footprint } from './buildings.js'
import { entryPlanting, siteClearance } from './grounds.js'
import { inGarden, garden } from './garden.js'
import { shape, stroke } from './paper-architecture.js'

// SVG 轴测纸面上按山脊方向逐圈收笔，使用相同种子固定水彩碎边与植被位置。
function contour(x,z,w,d,t,j,random) {
  const points=Array.from({length:44},(_,i)=>{
    const a=2*Math.PI*i/44
    const ripple=1+.079*Math.cos(a*3+j)+.061*Math.sin(a*7+.26*j)+random()*.066
    return [Math.round(x+w*Math.cos(a)*ripple*t),Math.round(z+d*Math.sin(a)*ripple*t)]
  })
  const middle=(a,b)=>[(a[0]+b[0])*.5,(a[1]+b[1])*.5]
  return 'M'+middle(points[0],points.at(-1)) + points.map((p,i)=>
    'Q'+p+' '+middle(p,points[(i+1)%points.length])).join('')+'Z'
}

function distance(segments,x,z) {
  let best=Infinity
  for(const [a,b,dx,dz,len,width] of segments){
    const u=x-a,v=z-b,t=Math.max(0,Math.min(1,(u*dx+v*dz)/len))
    const diff=(u-dx*t)**2+(v-dz*t)**2
    if(diff<(best+width)**2)best=Math.min(best,Math.sqrt(diff)-width)
  }
  return best
}

export function campusDrawing(campus) {
  const random=randomStream(98221)
  const terrain=[],trees=[],strips=new Map(),plazas={path:'',stone:'',plaza:''}
  const margin=siteClearance(campus)
  const segments=campus.streets.map(([[x,z],[u,v]],i)=>{
    const w=campus.roadInfo[i].width
    strips.set(w,(strips.get(w)||'')+stroke([[x,z],[u,v]]))
    return [x,z,u-x,v-z,(u-x)**2+(v-z)**2,w/2]
  })
  for(const r of campus.aprons)plazas[r.finish]+=shape(footprint(r))
  // 每株树都在真实道路、建筑与水域之外，湖岸以柳树为主。
  function grove(x,z,h,wood=false,alt=0,kind='') {
    if(!contains(campus.boundary,[x,z])||campus.water.some(lake=>contains(lake,[x,z])))return
    if(margin(x,z)<h*.33||distance(segments,x,z)<h*.33+1.75||inGarden(x,z,h*.18))return
    const p=project(x,z,alt)
    if(trees.some(t=>(p.x-t.x)**2+(p.z-t.z)**2<(h+t.h)**2*.096))return
    const a=random()
    const tone=kind||(wood?(a<.17?'cedar':a<.54?'pine':'broad'):(a<.073?'bloom':a<.4?'lime':'broad'))
    const scale=h/16
    const transform='translate('+p.x.toFixed(2)+' '+p.z.toFixed(2)+') scale('+
      (scale*(random()<.5?-1:1)).toFixed(2)+' '+scale.toFixed(2)+')'
    trees.push({...p,h,tone,transform,depth:p.z+alt})
  }
  for(const [i,[x,z,w,d,height]] of campus.hills.entries()){
    for(const [j,t] of [1,.86,.67,.48,.27].entries()){
      terrain.push({d:contour(x-j*w*.031,z-j*d*.045,w,d,t,i,random),shade:j,first:i===0})
    }
    for(let n=0;n<Math.min(w*d/114,329);n++){
      const a=random()*2-1,b=random()*2-1,edge=1-a*a-b*b
      if(edge<.08)continue
      grove(x+w*a,z+d*b,8+random()*10,true,height*edge**2*.79)
    }
  }
  entryPlanting(grove)
  for(const [a,b] of garden.trees){
    const [u,v]=point(a,b),p=project(u,v)
    trees.push({...p,h:9,depth:p.z,tone:'willow',transform:'translate('+p.x+' '+p.z+') scale(.72)'})
  }
  for(const [x,z,dx,dz,length,halfWidth] of segments) {
    const l=Math.sqrt(length)
    for(const side of [-1,1])for(let s=6;s<l;s+=9.4){
      if(random()<.22)continue
      const spread=(halfWidth+5.8+random()*2.2)*side
      const u=x+(dx*s-dz*spread)/l,v=z+(dz*s+dx*spread)/l
      grove(u,v,6.3+random()*4.1,false,0,u<683&&u>622&&v>206?'willow':'')
    }
  }
  for(let k=0;k<783;k++)grove(310+random()*587,68+random()*681,7.5+random()*4)
  const roads=[...strips].map(([width,d])=>({width,d}))
  const bridges=campus.bridges.map(b=>({d:shape(footprint(b)),rails:stroke(footprint(b).slice(0,2))+stroke(footprint(b).slice(2))}))
  const lawns=[[-100,-55,36,43],[-193,70,44,15],[146,-46,13,12],[175,-14,17,14],[-315,569,125,20]]
    .map(([x,z,w,d])=>contour(...point(x,z),w,d,.8,2,random))
  return {terrain,trees:trees.sort((a,b)=>a.depth-b.depth),roads,bridges,plazas,lawns}
}
