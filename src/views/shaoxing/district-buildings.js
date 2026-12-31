import * as T from 'three'
import { noise } from './landscape.js'

// 只替换补景民居。原有轮廓、厂房和远景仍使用原模型。
export function campusBuildings(houses,kit,origin,elevation){
  const placements=[],remaining=[]
  const sizes=new Map()
  for(const name of ['courtyard','residence','shop','tower']){
    const asset=kit.get(name)
    if(asset?.parts.length&&!asset.bounds.isEmpty())sizes.set(name,asset.bounds.getSize(new T.Vector3()))
  }
  for(const row of houses){
    const [x,z,w,d,h,yaw,kind]=row
    const u=Math.round(x+origin[0]),v=Math.round(z+origin[1])
    const pick=noise(u+37,v-19)
    if(kind===2||Math.hypot(x,z)>320||w<8||d<7||w>30||d>20||h<5||pick>(h>17?.62:.30)){
      remaining.push(row);continue
    }
    // 塔楼仅用于较高且形状合适的少量地块。
    const choice=h>19&&pick<.24?'tower':h>13?'residence':
      ['courtyard','shop','residence'][Math.floor(noise(u-15,v+61)*3)]
    const candidates=[choice,...['courtyard','residence','shop'].filter(n=>n!==choice)]
    let placement
    for(const name of candidates){
      const size=sizes.get(name)
      if(!size||!size.x||!size.y||!size.z)continue
      const sx=w*.97/size.x,sy=h/size.y,sz=d*.97/size.z
      // 极端拉伸会损坏立面比例，留给原来的街坊模型处理。
      const ratio=sx/sz,vertical=sy/Math.sqrt(sx*sz)
      if(ratio<.55||ratio>1.8||vertical<.35||vertical>3)continue
      placement={name,x,z,y:elevation(x,z),angle:yaw,sx,sy,sz}
      break
    }
    if(placement)placements.push(placement)
    else remaining.push(row)
  }
  return {placements,remaining}
}
