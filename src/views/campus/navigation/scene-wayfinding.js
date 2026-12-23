import { Matrix4, Vector3 } from 'three'
import { bearing } from './streets.js'
import { arrangeStreets } from './labels.js'
import { roadSurface } from '../site-plan.js'

// 当相机、工具栏或楼名占位变化时，按地图的投影矩阵重排路名。静止时复用结果。
export function createWayfinding(roads,publish){
  const view=new Matrix4(),previous=new Matrix4()
  const pos=new Vector3()
  let previousKey='',oldAngle=-1,hidden=false
  function update(camera,state,bounds,occupied,range){
    camera.getWorldDirection(pos)
    const heading=Math.round(bearing(pos.x,pos.z)*10)/10%360
    const {width:w,height:h,compact,left,right}=bounds
    const {layers,street}=state
    if(!roads.length||!layers.names||state.detail||range<50||camera.position.y<24){
      if(!hidden||oldAngle!==heading)publish(heading,null)
      oldAngle=heading
      hidden=true
      return
    }
    view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    const key=[street,w,h,left,right,layers.district,layers.roads,...occupied.map(p=>[p.x,p.y,p.half].join(','))].join('|')
    if(!hidden&&oldAngle===heading&&key===previousKey&&view.equals(previous))return
    previous.copy(view)
    previousKey=key
    oldAngle=heading
    hidden=false
    const areas=occupied.map(p=>({x:p.x,z:p.y-(compact?11:15),rx:p.half,rz:compact?12:16}))
    const frame=arrangeStreets(roads,([x,z])=>{
      pos.set(x,roadSurface+.1,z).applyMatrix4(view)
      if(Math.abs(pos.z)>1)return null
      return [(1+pos.x)*w/2,(1-pos.y)*h/2]
    },{w,h,left,right},areas,street,{district:layers.district,campus:layers.roads,local:range<780})
    publish(heading,frame)
  }
  return update
}
