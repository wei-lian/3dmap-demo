import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three'

// 只在自动行走时显示近处路面箭头，保留深度检测，转弯时不会隔墙透出。
export function waymarks(scene,ground){
  const group=new Group(),s=ground.scale
  const arrow=new BufferGeometry()
  arrow.setAttribute('position',new Float32BufferAttribute([
    -.43,0,.19, 0,0,-.19, .43,0,.19, .43,0,.4, 0,0,.06, -.43,0,.4
  ],3))
  arrow.setIndex([0,1,4,0,4,5,1,2,3,1,3,4])
  const ring=new RingGeometry(.45,.53,48).rotateX(-Math.PI/2)
  const ink=new MeshBasicMaterial({color:0x073555,side:DoubleSide,transparent:true,opacity:.72,depthWrite:false})
  const aqua=new MeshBasicMaterial({color:0x69fff0,side:DoubleSide,transparent:true,opacity:.98,depthWrite:false})
  const marks=Array.from({length:5},(_,i)=>{
    const part=new Group(),shape=i===4?ring:arrow
    const edge=new Mesh(shape,ink),center=new Mesh(shape,aqua)
    edge.scale.set(1.14,1,1.14)
    edge.renderOrder=6
    center.renderOrder=7
    part.scale.setScalar(s)
    part.add(edge,center)
    group.add(part)
    return part
  })
  scene.add(group)
  function update(trip){
    group.visible=!!trip&&trip.status!=='blocked'
    if(!group.visible)return
    const end=trip.sample(Infinity)
    for(let i=0;i<marks.length;i++){
      const mark=marks[i],d=2.6+i*2.25
      const [x,z]=trip.sample(i===4?Infinity:d)
      const y=ground.elevation(x,z)
      mark.visible=y!=null&&(i===4||Math.hypot(x-end[0],z-end[1])>s)
      if(!mark.visible)continue
      const [a,b]=trip.sample(d+.5)
      mark.position.set(x,y+.055*s,z)
      mark.rotation.y=Math.atan2(x-a,z-b)
    }
  }
  return {update,dispose(){
    group.removeFromParent()
    for(const resource of [arrow,ring,ink,aqua])resource.dispose()
  }}
}
