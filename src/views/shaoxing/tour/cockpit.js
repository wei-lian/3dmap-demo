import * as T from 'three'

// 驾驶座坐标以相机眼点为原点，沿车道朝向固定。停车看向左侧时仍能转头看过车窗。
export function cockpit(scene) {
  const root=new T.Group()
  root.name='车内前景'
  const leather=new T.MeshStandardMaterial({color:0x21303c,roughness:.83})
  const charcoal=new T.MeshStandardMaterial({color:0x121d27,roughness:.79})
  const trim=new T.MeshStandardMaterial({color:0x99a9b1,roughness:.56})
  const dark=new T.MeshStandardMaterial({color:0x050e17,roughness:.61})
  function add(parent,geometry,material,x,y,z){
    const obj=new T.Mesh(geometry,material)
    obj.position.set(x,y,z);parent.add(obj)
    return obj
  }
  // 前挡风玻璃下缘和仪表台采用同一条弧形截面。
  function dash(y,z,bend,tall,deep,material) {
    const g=new T.BoxGeometry(2.05,tall,deep,48,1,1)
    const attr=g.attributes.position
    for(let i=0;i<attr.count;i++){
      const x=attr.getX(i)
      attr.setZ(i,attr.getZ(i)+bend*(x-.29)**2)
      attr.setY(i,attr.getY(i)-.029*x*x)
    }
    g.computeVertexNormals()
    return add(root,g,material,.29,y,z)
  }
  dash(-.505,-.783,.097,.325,.52,leather)
  dash(-.432,-.968,.13,.162,.27,charcoal)
  dash(-.443,-.791,.092,.015,.56,trim)
  dash(-.473,-.775,.092,.043,.547,dark)
  for(const x of [-.38,.42,.87]){
    for(let j=0;j<5;j++)add(root,new T.BoxGeometry(.19,.002,.009),charcoal,x,-.341,-.875+j*.018)
  }
  const wheel=new T.Group()
  wheel.position.set(0,-.377,-.505)
  wheel.rotation.x=-.285
  root.add(wheel)
  add(wheel,new T.TorusGeometry(.175,.021,10,68),charcoal,0,0,0)
  add(wheel,new T.TorusGeometry(.161,.003,6,64),trim,0,0,.014)
  add(wheel,new T.TorusGeometry(.175,.022,10,5,.072),
    new T.MeshBasicMaterial({color:0xe4bd80}),0,0,0).rotation.z=Math.PI/2-.036
  scene.add(root)
  return (camera,state)=>{
    const {node,elapsed}=state
    const route=node.route
    root.visible=!!route
    if(!route)return
    const car=route.at(elapsed)
    root.position.copy(camera.position)
    root.rotation.y=-car.heading
    const steer=route.at(elapsed+.77).heading-route.at(elapsed-.77).heading
    wheel.rotation.z=-steer*1.72
  }
}
