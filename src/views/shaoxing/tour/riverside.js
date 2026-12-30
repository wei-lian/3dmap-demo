import { BoxGeometry, CircleGeometry, Color, CylinderGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Quaternion, Vector3 } from 'three'
import { townWorkshop } from '../models/town-mesh.js'
import { cycleLine } from './streetscape.js'

const rubber=0x283338,alloy=0x9aabad,skin=0xe6b18a,navy=0x283b4d
const radius=.333,slope=11/292,wheelBase=1.108
const {sin,cos,PI}=Math

// 车轮沿 +X 方向行进，两侧脚踏相差半周。由髋、踝两点解出膝关节，保持腿长不变。
export function pedalPose(distance,side) {
  const phase=-distance/(radius*2.42)+(side<0?PI:0)
  const z=side*.126
  const ankle=[.165*cos(phase)-.044,.392+.165*sin(phase),z]
  const hip=[-.145,1.012,z]
  const dx=ankle[0]-hip[0],dy=ankle[1]-hip[1],length=Math.hypot(dx,dy)
  const bend=Math.sqrt(Math.max(0,.426**2-.25*length**2))/length
  const knee=[hip[0]+dx*.5-dy*bend,hip[1]+dy*.5+dx*bend,z]
  const pedal=[ankle[0]+.044,ankle[1]-.091,z]
  return {hip,knee,ankle,pedal}
}

function wheel({face,beam}) {
  for(const [r,thickness,shade,width] of [[radius,.035,rubber,.045],[radius-.033,.015,alloy,.022]]){
    const at=(i,h,k)=>[h*cos(PI*i/16),h*sin(PI*i/16),k*width/2]
    for(let i=0;i<32;i++){
      face([at(i,r,1),at(i,r,-1),at(i+1,r,-1),at(i+1,r,1)],shade)
      for(const s of [-1,1]){
        const points=[at(i,r,s),at(i+1,r,s),at(i+1,r-thickness,s),at(i,r-thickness,s)]
        face(s>0?points:points.reverse(),shade)
      }
    }
  }
  for(let i=0;i<12;i++)beam([0,0,0],[.297*cos(i*PI/6),.297*sin(i*PI/6),0],.006,.006,alloy)
}

function buildBike(w,clothes,frame,helmet) {
  const {part,beam,box,turn}=w
  part('河畔单车与骑行者',()=>{
    const axle=[0,.301,0],head=[.385,.751,0],seat=[-.156,.825,0]
    const rear=[-wheelBase/2,radius,0],front=[wheelBase/2,radius,0]
    for(const [a,b] of [[axle,seat],[axle,head],[axle,rear],[seat,head],[seat,rear],[head,front]])beam(a,b,.038,.042,frame)
    beam([.46,.627,0],[.34,1.036,0],.029,.032,alloy)
    beam(seat,[-.176,.917,0],.031,.031,alloy)
    box(-.152,.9,0,.248,.05,.201,rubber)
    box(.36,1.016,0,.032,.033,.65,alloy)
    box(.435,.807,0,.044,.064,.067,0xffeeac)
    box(-.58,.712,0,.029,.059,.073,0xdb492a)
    box(-.52,.688,0,.35,.026,.164,alloy)
    beam([-.54,.703,0],[-.38,.41,0],.015,.014,alloy)
    for(const s of [-1,1]){
      box(.347,1.008,.25*s,.056,.044,.125,rubber)
      beam([.525,.361,.038*s],[.413,.644,.047*s],.029,.026,alloy)
      beam([-.529,.343,.054*s],[-.19,.769,.052*s],.02,.017,alloy)
    }
    // 肩部向前，手掌落在两侧把套，背包随上身倾斜。
    turn(-.127,.945,0,[[0,.147],[.082,.186],[.132,.174]],9,navy)
    beam([-.137,1.049,0],[.073,1.437,0],.349,.247,clothes)
    beam([-.286,1.09,0],[-.134,1.421,0],.266,.134,0x735340)
    for(const s of [-1,1]){
      const shoulder=[.064,1.394,.168*s],elbow=[.148,1.152,.237*s],wrist=[.351,1.04,.245*s]
      beam(shoulder,elbow,.115,.118,clothes)
      beam(elbow,wrist,.074,.082,skin)
      turn(wrist[0],1.02,wrist[2],[[0,.052],[.073,.046]],7,skin)
      beam([-.152,1.398,.108*s],[.127,1.448,.147*s],.036,.03,0x76543c)
      beam([.127,1.448,.147*s],[.087,1.264,.149*s],.031,.026,0x76543c)
    }
    turn(.118,1.386,0,[[0,.083],[.13,.074]],8,skin)
    turn(.151,1.469,0,[[0,.068],[.085,.128],[.192,.128],[.229,.091]],10,skin,.88)
    turn(.115,1.558,0,[[0,.134],[.124,.138]],9,0x362a25)
    turn(.137,1.628,0,[[0,.166],[.045,.158],[.126,.084],[.137,.042]],11,helmet,.92)
    box(.272,1.629,0,.115,.017,.21,helmet)
    for(const s of [-1,1]){
      box(.264,1.57,.045*s,.02,.026,.048,navy)
      beam([.154,1.485,.059*s],[.111,1.649,.128*s],.013,.013,navy)
    }
  })
  for(const s of [-1,1]){
    part('辐条车轮',()=>wheel(w))
    w.root.children.at(-1).position.set(s*wheelBase/2,radius,0)
  }
  for(const m of w.root.children)m.castShadow=false
}

function rider(start,speed,clothes,frame,helmet) {
  const w=townWorkshop('河畔慢行道 · 骑行',33)
  buildBike(w,clothes,frame,helmet)
  const root=w.root,tires=root.children.slice(1,3)
  const stock=new MeshLambertMaterial()
  const links=new InstancedMesh(new CylinderGeometry(1,1,1,7),stock,6)
  const shoes=new InstancedMesh(new BoxGeometry(),stock,2)
  const Y=new Vector3(0,1,0),a=new Vector3(),b=new Vector3(),mid=new Vector3()
  const matrix=new Matrix4(),rotation=new Quaternion(),scale=new Vector3()
  // 动态肢体以整车为单位裁剪。腿和鞋的第一帧包围球不能代替整个骑行周期。
  links.frustumCulled=shoes.frustumCulled=false
  for(let i=0;i<6;i++)links.setColorAt(i,new Color(i%3===2?alloy:navy))
  for(let i=0;i<2;i++)shoes.setColorAt(i,new Color(0xffedd2))
  root.add(links,shoes)
  const shadow=new Mesh(new CircleGeometry(1,20),new MeshBasicMaterial({color:0x17212b,transparent:true,opacity:.24,depthWrite:false}))
  shadow.rotation.x=-PI/2
  shadow.position.set(-.11,.008,-.07)
  shadow.scale.set(1.01,.274,1)
  root.add(shadow)
  root.rotation.y=-Math.atan(slope)
  const length=Math.hypot(1,slope)
  function link(i,from,to,r) {
    a.fromArray(from);b.fromArray(to)
    mid.lerpVectors(a,b,.5)
    b.sub(a)
    scale.set(r,b.length()+.013,r)
    rotation.setFromUnitVectors(Y,b.normalize())
    links.setMatrixAt(i,matrix.compose(mid,rotation,scale))
  }
  function animate(time) {
    const d=time*speed,x=start+d/length
    root.position.set(x,.969,cycleLine(x))
    for(const tire of tires)tire.rotation.z=-d/radius
    for(let i=0;i<2;i++){
      const {hip,knee,ankle,pedal}=pedalPose(d,2*i-1)
      link(i*3,hip,knee,.078)
      link(i*3+1,knee,ankle,.056)
      link(i*3+2,[0,.301,pedal[2]],pedal,.015)
      shoes.setMatrixAt(i,matrix.makeScale(.235,.078,.113).setPosition(pedal[0],pedal[1]+.047,pedal[2]))
    }
    links.instanceMatrix.needsUpdate=shoes.instanceMatrix.needsUpdate=true
  }
  return {root,animate}
}

export function riverside(scene){
  const people=[rider(119,3.64,0xda7235,0x1c9793,0xf4d493),rider(45,3.24,0x28798b,0xeeb84e,0xc64d38)]
  scene.add(...people.map(p=>p.root))
  return time=>{
    for(const p of people) {
      p.root.visible=time>=-7&&time<29
      if(p.root.visible)p.animate(time)
    }
  }
}
