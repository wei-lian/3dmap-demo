import * as T from 'three'
import { Line2 } from 'three/addons/lines/Line2.js'
import { LineGeometry } from 'three/addons/lines/LineGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'

// 用同一组车道坐标画出道路预览。两景间的示意连接线独立配置，避免假装全程行车。
export function cityRoute(geo,tour,script,items) {
  const root=new T.Group()
  const drive=tour.nodes.find(n=>n.route)
  const outline=new T.RingGeometry(.964,1,80).rotateX(-Math.PI/2)
  const zone=new T.CircleGeometry(.98,48).rotateX(-Math.PI/2)
  const rings=new Map()
  for(const item of items.filter(p=>p.priority===10)) {
    const group=new T.Group()
    const props={color:0xffcb6f,transparent:true,depthWrite:false,side:T.DoubleSide}
    group.add(new T.Mesh(outline,new T.MeshBasicMaterial({...props,opacity:.95})))
    group.add(new T.Mesh(zone,new T.MeshBasicMaterial({...props,opacity:.18})))
    group.position.copy(item.point)
    group.position.y=geo.height(group.position.x,group.position.z)+.022
    rings.set(item.id,group);root.add(group)
  }
  function band(pairs,color) {
    const group=new T.Group(),points=[]
    for (const [x,z] of pairs) {
      const p=new T.Vector3(x/1000,0,z/1000)
      const last=points.at(-1)
      if(last){
        const n=Math.ceil(last.distanceTo(p)/.014)
        for(let j=1;j<n;j++)points.push(last.clone().lerp(p,j/n))
      }
      points.push(p)
    }
    for(const p of points)p.y=geo.height(p.x,p.z)+.012
    const path=new LineGeometry().setPositions(points.flatMap(p=>p.toArray()))
    for(const [i,width,opacity] of [[0,10,.21],[1,3,.98]]) {
      const material=new LineMaterial({color,linewidth:width,transparent:true,opacity,depthTest:false,depthWrite:false})
      const mesh=new Line2(path,material)
      mesh.renderOrder=6+i
      group.add(mesh)
    }
    const dot=new T.Mesh(new T.SphereGeometry(.01,12,12),new T.MeshBasicMaterial({color:0xfff9d8,depthTest:false,transparent:true}))
    dot.renderOrder=9;group.add(dot)
    const curve=new T.CatmullRomCurve3(points)
    root.add(group)
    return (visible,time,distance)=>{
      group.visible=visible
      if(visible) {
        dot.position.copy(curve.getPointAt((time*.12)%1))
        dot.scale.setScalar(distance*.41)
      }
    }
  }
  const [ox,oz]=script.frames.street.origin
  const road=drive&&band(drive.route.points.map(([x,z])=>[x+ox,z+oz]),0x5afae0)
  const transfer=script.cityRoute?.transfer?.length>1&&band(script.cityRoute.transfer,0xffba55)
  function update(time,distance,layers,highlight,chapter) {
    const near=distance<16
    const scene=layers.includes('scenic') || layers.includes('heritage')
    if(road)road(near&&(layers.includes('traffic')||chapter==='downtown'),time,distance)
    if(transfer)transfer(near&&scene&&chapter!=='downtown',time,distance)
    for(const [id,group] of rings) {
      group.visible=scene&&near
      group.scale.setScalar((id==='luxun'?.137:.065)*(1+.1*Math.sin(time*3)))
      group.children[1].material.opacity=(highlight.includes(id)?.29:.15)*(.32+.68*T.MathUtils.smoothstep(distance,1,5))
    }
  }
  return {root,update}
}
