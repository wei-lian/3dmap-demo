import * as T from 'three'
import { planSize } from '../local-sites.js'
import { walkGround } from '../walk-ground.js'
import { finishes } from '../finishes.js'
import { release } from '../viewer.js'
import { traffic } from './traffic.js'
import { cockpit } from './cockpit.js'
import { walkingProfile } from './itinerary.js'
import { watchGeometry } from './visibility.js'
import { shopSigns } from './shop-signs.js'
import { canalMotion } from './canal-motion.js'

// 在街区中挖出故里模型的有向矩形，避免街坊底面盖住河道。
function clipToSite(root,model) {
  const [width,depth]=planSize('luxun')
  const planes=[[1,0,-width/2],[-1,0,-width/2],[0,1,-depth/2],[0,-1,-depth/2]]
    .map(([x,z,k])=>new T.Plane(new T.Vector3(x,0,z),k+.03).applyMatrix4(model.matrixWorld))
  root.traverse(mesh=>{
    if (!mesh.material) return
    mesh.material.clippingPlanes=planes
    mesh.material.clipIntersection=true
    mesh.material.clipShadows=true
  })
}

function sunRig(scene) {
  const sun=new T.DirectionalLight(0xffe2bf,2.18)
  sun.castShadow=true
  sun.shadow.mapSize.set(1536,1536)
  const sky=new T.HemisphereLight(0xe3f4ff,0xffe6d4,1.53)
  scene.add(sky,sun,sun.target)
  let range=0
  function update(point,radius,renderer) {
    if(range===radius&&point.distanceTo(sun.target.position)<radius*.39)return
    range=radius
    sun.target.position.copy(point)
    sun.position.set(.72,1.17,.56).multiplyScalar(range*2).add(point)
    sun.shadow.normalBias=Math.max(.018,range*.00065)
    sun.shadow.bias=range<63?-.000073:-.00025
    Object.assign(sun.shadow.camera,{left:-range,right:range,top:range,bottom:-range,near:.2,far:range*6})
    sun.shadow.camera.updateProjectionMatrix()
    renderer.shadowMap.needsUpdate=true
  }
  return {update,interior:active=>{sky.intensity=active?2.27:1.53},dispose:()=>sun.shadow.dispose()}
}

export async function localWorld(id,assets,renderer,invalidate,signal) {
  const {city,tour}=assets
  const {root,road,around}=await assets.getWorld(id)
  if(signal.aborted){release(root);release(road);release(around);signal.throwIfAborted()}
  const scene=new T.Scene()
  scene.fog=new T.Fog(0xd3e6eb,42,370)
  scene.background=new T.Color(0xb7d8eb)
  const rig=sunRig(scene), street=id==='luxun'
  const toWorld=values=>new T.Vector3(...values).applyMatrix4(root.matrixWorld)
  const ground=walkGround(root)
  const profiles=new Map()
  for(const n of tour.nodes) if(n.frame===id&&n.cameraType==='walk'){
    profiles.set(n.id,walkingProfile(n,ground))
  }
  // 水面延伸至北岸的远景河埠，消除桥洞中远近两段水面之间的拼接线。
  const art=finishes(root,id,id==='bazi'?[118,228]:planSize(id),invalidate,renderer)
  art.group.position.copy(root.position)
  root.updateMatrixWorld()
  scene.add(root,art.dome,art.group,around)
  let streetArt,vehicles,interior
  if (street) {
    streetArt=finishes(road,'street',planSize('street'),invalidate,renderer,undefined,shopSigns)
    release(streetArt.dome)
    clipToSite(road,root)
    clipToSite(streetArt.group,root)
    scene.add(road,streetArt.group)
    vehicles=traffic(scene)
    interior=cockpit(scene)
  }
  const stop=city.stops.find(s=>s.id===id)
  const showModel=watchGeometry(root)
  const showRoad=road&&watchGeometry(road)
  const showDistant=watchGeometry(around,true)
  const boats=street?null:canalMotion(root,art.group,tour)
  const features=stop.features.map(f=>({...f,site:id,point:toWorld(f.marker||f.target),layer:'feature'}))
  const leaves=art.group.getObjectByName('树冠细枝')
  const ray=new T.Raycaster()
  function pick(mouse,camera) {
    ray.setFromCamera(mouse,camera)
    const hit=ray.intersectObjects(road?[root,road]:[root]).find(h=>h.object.visible)
    if (!hit) return
    const name=hit.object.name
    if (hit.object.parent===road){
      if (!/建筑|商铺|街坊示意|指路牌/.test(name))return
      return {layer:'building',name,point:hit.point,area:'越城区',site:id,
        description:'鲁迅中路与中兴中路一带的街景示意，临街铺面、标志和绿化为展示补景。'}
    }
    const feature=features.find(f=>f.mesh.split('|').some(key=>name.includes(key)))
    if(feature)return feature
    if(!/地表|底座|水面/.test(name))return {layer:'building',site:id,name,point:hit.point,area:'越城区',description:stop.description}
  }
  function transform(pose,frame) {
    if(frame===id) {
      pose.position.applyMatrix4(root.matrixWorld)
      pose.target.applyMatrix4(root.matrixWorld)
    }
    return pose
  }
  function update(camera,state,manual) {
    const {node,elapsed}=state
    const local=node.frame!=='street'
    const aerial=camera.position.y>23
    const inside=street&&node.interior&&!manual
    rig.update(camera.position,aerial?157:local?41:58,renderer)
    rig.interior(inside)
    if(leaves)leaves.visible=!inside
    const time=node.frameOffset+elapsed
    const lookingAtWater=!street||root.worldToLocal(camera.position.clone()).z>46
    const reflection=local&&!aerial&&!inside&&lookingAtWater
    art.update(camera,true,'晴天',reflection,time)
    boats?.(time)
    if(street){
      streetArt.update(camera,true,'晴天',false)
      const time=node.cameraType==='drive'?elapsed:node.id==='descent'?elapsed-node.duration:30
      vehicles(time)
      interior(camera,state)
      // 靠近故里后，保留来路作为远景，避免把细节渲染到每个像素。
      const needStreet=!inside&&(!local||aerial||camera.position.x>-44||camera.getWorldDirection(new T.Vector3()).x>-.42)
      around.visible=!local||aerial
      road.visible=streetArt.group.visible=needStreet
    }
    scene.fog.near=aerial?120:local?31:56
    scene.fog.far=aerial?565:local?237:321
    const shadowReach=aerial?185:local?36:51
    showModel(camera,inside?25:scene.fog.far,reflection,inside?16:shadowReach)
    showRoad?.(camera,scene.fog.far,reflection,shadowReach)
    showDistant(camera,scene.fog.far,reflection,0)
  }
  return {scene,id,features,ground,profiles,root,transform,toWorld,pick,update,inset:road?.userData.inset,dispose(){
    rig.dispose();art.dispose();streetArt?.dispose();release(scene)
  }}
}
