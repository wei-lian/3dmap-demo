import * as T from 'three'
import { point,unit } from '../nanshan/buildings.js'
import { gatePoint } from './ground.js'
import { bearing,headingName } from '../navigation/streets.js'

// 虚拟导览牌避开通行带，正反面分别计算目的地的实际相对方位。不是现场路牌的测绘点。
export function signPlan(campus){
  if(!campus.wings)return []
  const n=campus.nodes
  return [
    [gatePoint(-10.18,10.87),225,'南山正门','NANSHAN GATE',
      ['寅初路',n.hill],['城南大道',gatePoint(-60,0)]],
    [gatePoint(42,12),225,'校门广场','GATE PLAZA',['寅初路',n.hill],['景岳路',n.stadium]],
    [point(-9,-6.7),270,'寅初路','YINCHU RD',['图书馆',n.library],['元培南路',n.waterfront]],
    [point(8,7.4),0,'元培南路','YUANPEI S RD',['寅初路',n.west],['南山正门',n.gate]],
    [point(-296,7.2),90,'寅初路','YINCHU RD',['阳明湖',n.bridgeWest],['常禧路出口',n.westGate]],
    [point(-8,142),180,'元培南路','YUANPEI S RD',['田径场',n.field],['南山食堂',n.food]],
    [point(-6,182),214,'元培南路','YUANPEI S RD',['阳明湖',n.lookout],['文澜书院',n.wenlan]],
    [point(-6,323),180,'元培南路','YUANPEI S RD',['南山食堂',n.food],['景岳路',n.stadiumEnd]],
    [point(109,13),180,'景岳路','JINGYUE RD',['寅初路',n.hill],['田径场',n.field]],
    [point(105,151),0,'景岳路','JINGYUE RD',['财贞楼',n.east],['南山食堂',n.food]],
    [point(105,225),0,'景岳路','JINGYUE RD',['综合实验楼',n.lab],['秀松书院',n.newlyBuilt]],
    [point(51,-206),206,'文渊路入口','WENYUAN RD',['城南大道',point(59,-227)],['元培南路',n.crossing]],
    [point(-475,-127),90,'常禧路出口','CHANGXI RD',['常禧路',point(-509,-120)],['图书馆',n.library]]
  ].map(([at,angle,title,english,...links])=>({at,angle,title,english,links}))
}

// 罗盘箭头相对读牌者，文字标明世界方位。独立绘制正反面，反面文字不会镜像。
function face(ctx,x,y,sign,reverse){
  const w=512,h=256
  ctx.save()
  ctx.translate(x,y)
  ctx.fillStyle='#0b314e'
  ctx.fillRect(0,0,w,h)
  ctx.fillStyle='#03675d'
  ctx.fillRect(5,5,w-10,103)
  ctx.fillStyle='#eecc79'
  ctx.fillRect(5,109,w-10,5)
  ctx.textBaseline='middle'
  ctx.fillStyle='#fff'
  ctx.font='bold 64px "Microsoft YaHei",sans-serif'
  ctx.fillText(sign.title,22,57,342)
  ctx.fillStyle='#d7fff2'
  ctx.textAlign='right'
  ctx.font='bold 22px Arial,sans-serif'
  ctx.fillText(sign.english,490,68,155)
  ctx.font='bold 21px "Microsoft YaHei",sans-serif'
  ctx.fillText('校园导览',490,37)
  ctx.fillStyle='#81c1ce'
  ctx.fillRect(19,181,474,2)
  sign.links.forEach(([text,[tx,tz]],i)=>{
    const angle=bearing(tx-sign.at[0],tz-sign.at[1])
    const relative=angle-sign.angle+(reverse?180:0),y=149+68*i
    ctx.save()
    ctx.translate(49,y)
    ctx.rotate(relative*Math.PI/180)
    ctx.strokeStyle='#87eced'
    ctx.lineWidth=8
    ctx.lineCap='round'
    ctx.beginPath()
    ctx.moveTo(0,18);ctx.lineTo(0,-18);ctx.moveTo(-15,-3);ctx.lineTo(0,-18);ctx.lineTo(15,-3);ctx.stroke()
    ctx.restore()
    ctx.textAlign='left'
    ctx.fillStyle='#f6ffff'
    ctx.font='bold 46px "Microsoft YaHei",sans-serif'
    ctx.fillText(text,98,y,267)
    ctx.textAlign='right'
    ctx.fillStyle='#a1dce0'
    ctx.font='bold 36px "Microsoft YaHei",sans-serif'
    ctx.fillText(headingName(angle),483,y)
  })
  ctx.restore()
}

// 共享一张文字图集与一组实例化支柱，只在近地视角中出现。
export function wayfindingSigns(scene,ground,signs){
  const group=new T.Group()
  group.name='虚拟校园导览牌'
  const canvas=document.createElement('canvas')
  canvas.width=2048
  canvas.height=2048
  const pen=canvas.getContext('2d')
  const material=new T.MeshLambertMaterial({color:'#455960'})
  const plates=new T.InstancedMesh(new T.BoxGeometry(2.63,1.33,.11),material,signs.length)
  const shafts=new T.InstancedMesh(new T.CylinderGeometry(.056,.078,2.83,10),material,signs.length)
  const base=new T.InstancedMesh(new T.CylinderGeometry(.17,.23,.21,12),material,signs.length)
  const vertices=[],indices=[],coords=[],pose=new T.Object3D(),corner=new T.Vector3()
  signs.forEach((sign,i)=>{
    const {at:[x,z],angle}=sign
    const bottom=ground.elevation(x,z)??1.43
    pose.rotation.y=-angle*Math.PI/180
    pose.scale.setScalar(unit)
    const setHeight=y=>{
      pose.position.set(x,bottom+y*unit,z)
      pose.updateMatrix()
    }
    setHeight(.09);base.setMatrixAt(i,pose.matrix)
    setHeight(1.37);shafts.setMatrixAt(i,pose.matrix)
    setHeight(2.84);plates.setMatrixAt(i,pose.matrix)
    for(const side of [1,-1]){
      const tile=i*2+Number(side===-1),u=tile%4*512,v=Math.floor(tile/4)*256
      face(pen,u,v,sign,side===-1)
      const start=vertices.length/3
      for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        corner.set(1.29*side*a,.645*b,side*.058).applyMatrix4(pose.matrix)
        vertices.push(...corner.toArray())
        coords.push((u+256+a*253)/2048,1-(v+128-b*125)/2048)
      }
      indices.push(start,start+1,start+2,start,start+2,start+3)
    }
  })
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(coords,2))
  geometry.setIndex(indices)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const faces=new T.Mesh(geometry,new T.MeshBasicMaterial({map}))
  group.add(plates,shafts,base,faces)
  scene.add(group)
  return group
}
