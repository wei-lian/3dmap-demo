import * as T from 'three'
import { townWorkshop } from '../models/town-mesh.js'
import { riverside } from './riverside.js'

const { PI, sin, cos }=Math
const ink=0x142530,chrome=0xcad3d5
const paint=0xcddadd

// 车身按保险杠、腰线、窗线、车顶分层放样。局部 +X 指向车头。
function coachwork(w,color) {
  const {face,beam,box,place}=w
  function hull(sections) {
    let bottom
    for (const [y,front,back,width,taper,c] of sections) {
      const mid=(front+back)/2
      const top=[[front,0],[front-.025,width*.66],[front-taper*.42,width*.92],[front-taper,width],
        [mid,width*1.015],[back+taper,width],[back+taper*.33,width*.94],[back,width*.67],[back,0]]
      top.push(...top.slice(1,-1).reverse().map(([x,z])=>[x,-z]))
      const ring=top.map(([x,z])=>[x,y,z])
      if(bottom) {
        bottom.forEach((p,i)=>{
          const j=(i+1)%ring.length
          face([p,ring[i],ring[j],bottom[j]],c)
        })
      }else face(ring,ink)
      bottom=ring
    }
    face(bottom.reverse(),sections.at(-1)[5])
  }
  hull([[.19,2.03,-2.11,.819,.33,ink],[.27,2.21,-2.16,.87,.31,ink],[.42,2.22,-2.22,.899,.28,color],
    [.63,2.21,-2.22,.921,.305,color],[.773,2.19,-2.197,.92,.315,color],
    [.91,1.32,-2.14,.876,.332,color],[.973,1.27,-1.92,.857,.31,color]])
  hull([[.97,1.32,-1.94,.87,.29,ink],[1.016,1.235,-1.89,.86,.32,ink],
    [1.395,.55,-1.464,.756,.24,0x314958],[1.464,.377,-1.338,.715,.24,0x486374],
    [1.517,.26,-1.26,.7,.22,color],[1.55,.028,-1.09,.57,.22,color]])
  for(const k of [-1,1]) {
    beam([.969,1.006,k*.858],[.335,1.456,k*.705],.058,.051,color)
    beam([-1.68,1.005,k*.85],[-1.18,1.49,k*.692],.08,.089,color)
    beam([-.37,.969,k*.875],[-.46,1.463,k*.724],.055,.107,ink)
    beam([-1.65,.956,k*.879],[.924,.956,k*.89],.045,.029,chrome)
    beam([-1.11,.31,k*.921],[1.08,.31,k*.921],.023,.036,0x7a9098)
    for(const x of [-1.13,-.14])box(x,.827,k*.91,.215,.036,.034,0x758991)
    box(.77,.971,k*.92,.087,.047,.188,ink)
    box(.84,.997,k*1.019,.17,.101,.169,color)
    box(.755,1.008,k*1.027,.014,.078,.141,0x728d98)
    for(const [x,shade] of [[2.175,0xffffec],[-2.22,0xbd3822]]){
      place(x,.645,k*.63,-k*Math.sign(x)*.28,()=>{
        box(0,0,0,.093,.119,.411,ink)
        box(.032*Math.sign(x),.025,0,.067,.058,.39,shade)
        box(.027*Math.sign(x),.005,k*.19,.071,.085,.044,0xe98237)
      })
    }
  }
  box(2.213,.303,0,.041,.136,1.28,ink)
  box(2.212,.721,0,.031,.032,1.12,0xfdfceb)
  for(const s of [-1,1]){
    box(s*2.229,.429,0,.032,.172,.512,ink)
    box(s*2.255,.439,0,.03,.15,.48,0x57b484)
    for(let i=0;i<7;i++)box(s*2.272,.483,i*.057-.175,.012,.064,.017,ink)
  }
}

function wheelPair(w) {
  const {profile,box,place}=w
  for(const s of [-1,1]){
    for(const [r,c,d] of [[.344,0x151c21,.177],[.301,0x282c2c,.186],[.247,chrome,.191],[.228,0x273438,.199],[.086,0xd5dddc,.218]]){
      const ring=Array.from({length:24},(_,i)=>[r*cos(i*PI/12),r*sin(i*PI/12)])
      profile(ring,s*.869,d,c)
    }
    for(let i=0;i<8;i++){
      const a=i*PI*.25
      place(0,0,s*.973,0,()=>{
        const pts=[[.062,-.027],[.24,-.018],[.239,.04],[.061,.018]]
        profile(pts.map(([x,y])=>[x*cos(a)-y*sin(a),x*sin(a)+y*cos(a)]),0,.011,0xadb4b5)
      })
    }
    box(0,-.036,s*.981,.071,.072,.023,ink)
  }
}

function car(color) {
  const w=townWorkshop('小客车',17)
  w.part('客车车身',()=>coachwork(w,color))
  for(const x of [-1.39,1.38]) {
    w.part('车轮',()=>wheelPair(w))
    w.root.children.at(-1).position.set(x,.344,0)
  }
  const canvas=document.createElement('canvas')
  canvas.width=128;canvas.height=64
  const ctx=canvas.getContext('2d')
  ctx.filter='blur(6px)';ctx.fillStyle='#111924ec';ctx.fillRect(13,12,102,40)
  const shadow=new T.Mesh(new T.PlaneGeometry(5.33,2.83),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(canvas),transparent:true,opacity:.63,depthWrite:false
  }))
  shadow.rotation.x=-PI/2;shadow.position.set(.08,.043,0)
  w.root.add(shadow)
  for(const mesh of w.root.children)mesh.castShadow=false
  return w.root
}

export function traffic(scene) {
  const cyclists=riverside(scene)
  const rows=[car(paint),car(0x2b5a68),car(0xa5b0c1)]
  scene.add(...rows)
  rows[0].rotation.y=Math.atan2(-11,292)
  rows[1].rotation.y=rows[2].rotation.y=-PI/2-.051
  return t=>{
    cyclists(t)
    // 让第二辆对向车在观众转头前通过停靠点，留出完整的景墙视线。
    const x=33+t*8.2,z=-178+t*7.6,q=-239+t*8.65
    rows[0].position.set(x,1.018,(x+11)*11/292+1.98)
    rows[1].position.set(-11.4-z*.051,1.044,z)
    rows[2].position.set(-7.72-q*.051,1.044,q)
    for (const row of rows) {
      const axis=row===rows[0]?'x':'z'
      row.visible=Math.abs(row.position[axis])<314
      for(const wheel of row.children.slice(1,3))wheel.rotation.z=-row.position[axis]/.344
    }
  }
}
