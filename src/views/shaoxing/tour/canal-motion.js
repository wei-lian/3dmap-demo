import { Mesh, PlaneGeometry, ShaderMaterial } from 'three'
import { townWorkshop } from '../models/town-mesh.js'

const {sin,cos,PI}=Math

// 以讲解节点为时间锚点。主河两船同向，一艘从南堍经过，另一艘在石梁特写时过孔。
// 河埠处留出阶梯的退距，支流船的桨叶始终留在 3.8 m 宽的河道内。
export function canalTrack(id,t,stoneAt,finish) {
  const limit=(v,a,b)=>Math.max(a,Math.min(b,v))
  const phase=t*2.18+id*1.7
  const level=.021*sin(phase)+.011*cos(t*.93+id)
  const sway=.011*sin(phase-.27)
  const paddle=.47*sin(phase*.91)
  const heave=.119*cos(phase*.91)
  if(id===2){
    const x=-37+12*limit(t/finish,0,1)
    return {x,z:6.4,level,sway,paddle,heave,yaw:0}
  }
  const through=stoneAt+.52*(finish-stoneAt)
  const z=id===0 ? 7.6+29*limit(t/finish,0,1) : 29*limit(t/through-1,-1,.137)
  const x=id===0 ? -1.04+.185*sin(z*.23) : -.176+.35*(1-cos(z*.134))
  const tangent=id===0 ? .185*.23*cos(z*.23) : .35*.134*sin(z*.134)
  return {x,z,level,sway,paddle,heave,yaw:-PI/2+Math.atan(tangent)}
}

function oar(material) {
  // 以船侧桨架为支点，艄板上的手靠近短柄，桨叶摆动、入水与提起分相进行。
  const w=townWorkshop('划桨',13)
  w.part('乌篷船 · 木桨',()=>{
    w.beam([-.045,.155,.242],[.088,-.66,-.756],.045,.044,0x956236)
    w.beam([.071,-.474,-.535],[.105,-.846,-.906],.128,.031,0x6b402b)
    w.beam([-.045,.165,.257],[0,0,0],.045,.052,0xe2bc78)
  },material)
  const mesh=w.root.children[0]
  mesh.position.set(-2.32,.69,-.59)
  mesh.rotation.order='YXZ'
  return mesh
}

function wakeSurface(branch) {
  // 局部水面只覆盖船周围 10 m。先在船侧形成短波，向船尾两边扩散并衰减。
  const material=new ShaderMaterial({
    uniforms:{flow:{value:0},width:{value:branch?1.52:2.36}},
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 point;
      void main(){
        point=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 point;
      uniform float flow,width;
      void main(){
        float d=3.15-point.x;
        float v=abs(point.y);
        float gate=smoothstep(-.41,.35,d)*(1.-smoothstep(6.,10.2,d))*(1.-smoothstep(width-.4,width,v));
        float front=.13+.57*smoothstep(-.48,1.42,d)+.198*max(d-1.3,0.);
        float edge=v-front-.031*sin(7.5*point.x-flow*3.);
        float strip=exp(-abs(edge)*9.)+.47*exp(-abs(edge-.178)*20.);
        float turbulence=sin(edge*30.+d*2.3-flow*3.6)*.19+.71;
        float line=strip*turbulence*gate;
        float tail=smoothstep(5.28,7.,d)*(.51+.49*sin(10.*d-flow*5.+v*4.))*gate*(1.-smoothstep(.34,1.27,v));
        float shade=(1.-smoothstep(.43,1.03,v))*(1.-smoothstep(2.40,3.41,abs(point.x)));
        vec3 color=mix(vec3(.008,.058,.047),vec3(.64,.86,.76),smoothstep(.0,.38,line+tail));
        gl_FragColor=vec4(color,min(.53,.37*shade+.53*line+.21*tail));
        #include <colorspace_fragment>
      }`
  })
  const mesh=new Mesh(new PlaneGeometry(11,5),material)
  mesh.rotation.order='YXZ'
  mesh.rotation.x=-PI/2
  mesh.position.set(-1.69,.051,0)
  mesh.name='篷船水痕'
  return mesh
}

export function canalMotion(root,water,tour) {
  const boats=root.children.filter(m=>m.name.startsWith('乌篷船 · '))
  const nodes=tour.nodes.filter(n=>n.frame==='bazi')
  const start=nodes[0].start
  const finish=nodes.at(-1).end-start
  const detail=nodes.find(n=>n.id==='stone')
  const stoneAt=detail?detail.start-start:finish*.76
  const fleet=boats.map((boat,i)=>{
    const blade=oar(boat.material)
    boat.castShadow=false
    boat.rotation.order='YXZ'
    boat.add(blade)
    const wake=wakeSurface(i===2)
    water.add(wake)
    return {boat,blade,wake}
  })
  return t=>fleet.forEach(({boat,blade,wake},i)=>{
    const {x,z,yaw,sway,level,paddle,heave}=canalTrack(i,t,stoneAt,finish)
    boat.position.set(x,level,z)
    boat.rotation.set(sway,yaw,.006*sin(t*1.91+i))
    blade.rotation.set(heave,paddle,0)
    wake.position.set(x-1.69*cos(yaw),.051,z+1.69*sin(yaw))
    wake.rotation.y=yaw
    wake.material.uniforms.flow.value=t+i*2.1
  })
}
