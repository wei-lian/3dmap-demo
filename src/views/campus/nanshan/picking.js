import { Box3, Matrix4, Ray, Vector3 } from 'three'
import { turf } from './grounds.js'

// 主楼保留原网格与设备射线。其余建筑按实际翼楼分别求交，不会把折角中庭视作整间房屋。
export function sitePicker(campus) {
  const zones=[]
  function zone(site,x,z,w,d,h,rotation=0) {
    const inverse=new Matrix4().makeRotationY(-rotation*Math.PI/180).setPosition(x,turf,z).invert()
    const box=new Box3(new Vector3(-w/2,0,-d/2),new Vector3(w/2,h,d/2))
    zones.push({box,inverse,site})
  }
  for(const wing of campus.wings){
    const site=campus.places[wing.id]
    if (!site?.wing || wing.base)continue
    zone(site,wing.x,wing.z,wing.w,wing.d,wing.h,wing.angle)
  }
  zone(campus.places.field,...campus.track,.24)
  zone(campus.places.sports,...campus.courts,9.2)
  const local=new Ray(),at=new Vector3()
  return (ray,distance=Infinity)=>{
    let site
    for(const zone of zones) {
      local.copy(ray).applyMatrix4(zone.inverse)
      if(!local.intersectBox(zone.box,at))continue
      const depth=at.distanceTo(local.origin)
      if(depth>=distance)continue
      distance=depth
      site=zone.site
    }
    return site
  }
}

// 让相邻楼名分别向两侧伸展，连线末端仍然落在本楼的楼顶。
export function buildingLabel(anchorX,anchorY,half,step,occupied,bounds) {
  const {left,right,width,height,compact}=bounds
  const end=width-right
  const gap=compact ? 5 : 11
  const at=anchorY-gap
  function fits(x,y) {
    if(x-half<left+4||x+half>end-4||y<step+2||y>height-9)return false
    if(y<step+(compact?55:75) && (x+half>end-286 || x-half<left+66))return false
    if(compact && y<step+116 && x+half>end-170)return false
    if(!compact && Math.abs(y-height*.5)<100+step && x+half>end-73)return false
    if(y>height-84 && Math.abs(x-(left+end)/2)<half+(compact?195:254))return false
    return !occupied.some(p=>Math.abs(p.x-x)<p.half+half+5&&Math.abs(p.y-y)<step)
  }
  const spread=half+(compact?6:11)
  const side=anchorX<(left+end)/2?1:-1
  for(const up of [0,1,2]){
    for(const dx of [0,spread*side,-spread*side]) {
      const x=Math.round(anchorX+dx),y=at-step*up-(dx?6:0)
      if(fits(x,y))return {x,y}
    }
  }
  for (const sign of [-1,1]) {
    const x=anchorX+sign*Math.round(half*2+13)
    for(const y of [at-10,at-step])if(fits(x,y))return {x,y}
  }
}

// 只给没有监测标签的楼体补楼号。标记跟随本楼屋面，前楼遮挡时直接隐去。
export function roofLabels(campus) {
  const blocks=campus.sites.filter(p=>p.wing)
  const occluders=campus.wings.filter(v=>!v.base).map(v=>{
    const transform=new Matrix4().makeRotationY(-v.angle*Math.PI/180).setPosition(v.x,turf,v.z)
    const box=new Box3(new Vector3(-v.w/2,0,-v.d/2),new Vector3(v.w/2,v.h,v.d/2))
    return {box,inverse:transform.invert()}
  })
  const point=new Vector3(),projected=new Vector3(),hit=new Vector3()
  const ray=new Ray(),local=new Ray()
  const previousView=new Matrix4()
  let previousBounds='',previousOccupied='',previous,roofAreas=[]
  // 用相机焦距估算楼体的屏幕尺寸。近地视角、校园全景和工具栏下均保留干净画面。
  return function positions(camera,bounds,occupied) {
    const {width,height,compact}=bounds
    const view=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    const limits=[width,height,compact,bounds.left,bounds.right].join(',')
    const labels=occupied.map(p=>[p.x,p.y,p.half].join(',')).join(';')
    if(previous&&view.equals(previousView)&&limits===previousBounds&&labels===previousOccupied){
      // 每帧业务标签重新入列，缓存命中时也必须给街名留下楼号的占位。
      occupied.push(...roofAreas)
      return previous
    }
    const firstRoof=occupied.length
    previousView.copy(view)
    previousBounds=limits
    previousOccupied=labels
    const focal=height*.5*camera.projectionMatrix.elements[5]
    const visible=new Map()
    for(const {id,wing:v} of blocks) {
      point.set(v.x,turf+v.h+.45,v.z)
      const distance=point.distanceTo(camera.position)
      const scale=focal/distance
      if(camera.position.y-point.y<distance*.39||scale<(compact?1.05:1.55)||v.w*scale<(compact?49:76))continue
      projected.copy(point).project(camera)
      if(Math.abs(projected.z)>1||Math.abs(projected.x)>1||Math.abs(projected.y)>1)continue
      const x=Math.round(width*(1+projected.x)/2),y=Math.round(height*(1-projected.y)/2)
      const half=compact?20:25
      const spot=buildingLabel(x,y,half,compact?27:33,occupied,bounds)
      if(!spot||Math.abs(spot.x-x)>1||y-spot.y>16)continue
      ray.origin.copy(camera.position)
      ray.direction.subVectors(point,camera.position).normalize()
      if(occluders.some(({box,inverse})=>{
        local.copy(ray).applyMatrix4(inverse)
        return local.intersectBox(box,hit)&&hit.distanceTo(local.origin)<distance
      }))continue
      occupied.push({...spot,half})
      visible.set(id,spot)
    }
    roofAreas=occupied.slice(firstRoof)
    previous=visible
    return previous
  }
}
