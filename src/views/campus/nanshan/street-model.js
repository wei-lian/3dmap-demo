import { gateRoad, streetside, distance } from '../district-layout.js'
import { offset } from './buildings.js'
import { segmentDistance, streetWidth } from './neighborhood.js'

// 路口采用同一组高程。校界外的街道缓降到原周边模型地坪。
export function streetModel(campus,streets){
  const elevations=new Map()
  function elevation(p){
    const key=String(p)
    if(elevations.has(key))return elevations.get(key)
    let min=Infinity
    campus.boundary.forEach((a,i,points)=>{
      min=Math.min(min,segmentDistance(p,a,points[(i+1)%points.length]))
    })
    const y=Math.min(1.62,Math.max(-.65,1.62-(min-32)*.05))
    elevations.set(key,y)
    return y
  }
  return function road(route,i){
    const a=route[i-1],b=route[i],len=distance(a,b)
    const w=streetWidth(route,i)
    const start=elevation(a),end=elevation(b)
    const dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len
    const p=(t,u,y)=>[a[0]+dx*t-dz*u,start+Math.max(0,Math.min(1,t/len))*(end-start)+y,a[1]+dz*t+dx*u]
    function paint(l,r,u,depth,h,color){
      if(r>l)streets.quad(p(l,u-depth/2,h),p(l,u+depth/2,h),p(r,u+depth/2,h),p(r,u-depth/2,h),color)
    }
    const curb=w/2+2.65
    paint(-4,len+4,0,w+5.3,-.089,'#91a598')
    paint(-4,len+4,0,w,0,'#48596a')
    const main=w===24
    const edge=main?13:9
    for(const side of [-1,1]){
      const u=curb*side
      const x=p(-4,u,-.09),y=p(len+4,u,-.09)
      streets.quad(x,y,[y[0],-2.02,y[2]],[x[0],-2.02,x[2]],'#627669')
      paint(edge,len-edge,(w/2-.66)*side,.22,.04,'#d1d2be')
      if(!main)continue
      for(let t=edge+6;t<len-edge-4;t+=11.2)paint(t,t+4.95,side*5.7,.19,.042,'#d3d2be')
      paint(edge,len-edge,side*.27,.23,.052,'#cda56d')
    }
    // 避免把主路黄线画入正门双车道。斑马线在路口停止线内侧。
    if(route!==gateRoad&&route!==streetside[1]&&len>48){
      for(let j=12;j<len-13;j+=14)paint(j,j+5,0,.22,.047,'#cfaf72')
    }
    if(len>54&&main){
      for(const at of [edge+2,len-edge-2]){
        for(let j=-8;j<=8;j++)paint(at-1.55,at+1.55,j*1.31,.61,.056,'#d2d3c5')
      }
    }
    return w
  }
}

const at=([x,z],h)=>[x,h,z]
export function edgeFeatures({land,water,houseAt,tree},plan){
  for (const {site,y,color,kind,top=y} of plan.surfaces) {
    const group=kind==='stream'?water:land
    group.quad(...[0,3,2,1].map(i=>at(site[i],i<2?top:y)),color)
  }
  for(const {site,floors,facing} of plan.rows)houseAt(site,floors,floors<=3,facing)
  for(const [x,z,h] of plan.trees)tree([x,z],h)
  // 停车场中的车辆按原地块坐标合批，车身、挡风玻璃与车顶为带底面的实体。
  for(const {x,z,angle,paint,site} of plan.cars){
    const ring=(width,depth)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>offset(x,z,angle,i*width/2,j*depth/2))
    function sides(bottom,top,y,h,color){
      for(let i=0;i<4;i++) {
        const j=(i+1)%4
        land.quad(at(bottom[i],y),at(top[i],h),at(top[j],h),at(bottom[j],y),color)
      }
    }
    const base=ring(1.48,3.26),top=ring(1.38,1.94)
    land.quad(...base.map(p=>at(p,-.918)),'#36454a')
    sides(base,site,-.918,-.69,'#394747')
    sides(site,site,-.69,-.18,paint)
    sides(site,top,-.18,.27,'#3b5663')
    land.quad(...top.reverse().map(p=>at(p,.27)),paint)
  }
}
