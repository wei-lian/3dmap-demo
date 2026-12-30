import { ground, quarter, stone, wood } from './old-quarter.js'

const { PI } = Math
const deck = 4.46
const lintel = 0xaea18a

// 文保尺寸和布局：绍兴市文旅局《绍兴古桥群》
// https://sxwg.sx.gov.cn/art/2020/7/22/art_1651021_34350340.html
// 四坡长参考 https://shaoxing.cncn.com/jingdian/baziqiao/profile
// 附属过水孔、踏步数量、沿岸民居与树木按照片及街巷推定。
function crossing(m) {
  const { part, place, box, beam, profile, turn, pick, treeHead, random } = m

  function coping(distance, slope=0, gap=1.76) {
    const count=Math.ceil(distance/gap)
    const post=.24
    for(let i=0;i<=count;i++) {
      const x=distance*i/count, y=x*slope
      box(x,y-.11,0,post,.98,post,pick(stone))
      turn(x,y+.86,0,[[0,.1],[.12,.165],[.18,.14],[.21,.073]],8,lintel)
      if(i===count)break
      const t=distance/count, dy=t*slope
      for (const [height,size] of [[.095,.17],[.31,.24],[.71,.135]])
        beam([x,y+height,0],[x+t,y+dy+height,0],.16,size,height===.31?0x988875:lintel)
      for (let j=1;j<=3;j++) {
        const cx=x+t*j/4, cy=cx*slope
        box(cx,cy+.38,0,.132,.34,.15,lintel)
        profile([[cx-.07,cy+.5],[cx+.07,cy+.5],[cx+.215,cy+.65],[cx-.215,cy+.65]],0,.152,lintel)
      }
    }
  }
  part('稽山河主孔 · 净跨4.5米 · 两壁各九柱',()=>{
    for(const s of [-1,1])place(0,0,0,s>0?0:PI,()=>{
      box(4.62,-.01,0,3.16,4.18,3.2,0x736758)
      box(2.94,-.01,0,.78,4.04,3.2,0x685d4e)
      for(let i=0;i<9;i++) {
        const z=(i-4)*.351
        profile([[2.25,0],[2.656,0],[2.76,3.69],[2.35,3.69]],z,.34,pick(stone))
      }
      box(2.72,3.67,0,.94,.33,3.2,lintel)
      for(const side of [-1,1])for(let j=0;j<11;j++) {
        const count=j%2?2:3
        for(let i=0;i<count;i++)box(3.178+(i+.5)*3.02/count,j*.375,side*1.615,3.02/count-.018,.364,.064,pick(stone))
      }
    })
  })
  part('七条石月梁 · 覆莲望柱 · 云拱斗子',()=>{
    for(let i=0;i<7;i++){
      const z=3.2*((i+.5)/7-.5)
      for(let j=0;j<8;j++){
        const x0=(j/8-.5)*4.85, x1=((j+1)/8-.5)*4.85
        const y=x=>4+.078*(1-(x/2.425)**2)
        profile([[x0,y(x0)],[x1,y(x1)],[x1,y(x1)+.46],[x0,y(x0)+.46]],z,3.2/7-.006,pick(stone))
      }
    }
    for(const s of [-1,1]){
      box(s*4.3125,4,0,3.775,.46,3.2,pick(stone))
      place(-2.425,deck,s*1.48,0,()=>coping(4.85))
    }
    place(-6.2,deck,-1.48,0,()=>coping(3.775))
    place(6.08,deck,1.48,PI/2,()=>coping(2.96))
  })
  // A continuous sloped stringer carries small stone treads. A side canal can
  // run below the middle of the flight, with no columns in either small span.
  function flight(run, opening) {
    const n=20, w=3.2, grade=(deck-ground)/run
    const high=x=>deck-grade*x
    const dx=run/n
    for(let i=0;i<n;i++) {
      const x=dx*i
      box(x+dx/2,high(x)-.48,0,dx-.009,.465,w,pick(stone))
    }
    profile([[0,high(0)-.8],[run,ground-.8],[run,ground-.23],[0,deck-.23]],0,w,0x9a8b76)
    for(const sign of [-1,1]) {
      place(0,deck-.08,sign*1.48,0,()=>coping(run,-grade))
      // Two parallel stone tracks support carts. Their lower faces intersect
      // the treads so each track reads as a continuous ramp between risers.
      beam([0,deck+.004,sign*.69],[run,ground+.004,sign*.69],.33,.323,0xc3b9a2)
    }
    const spans=opening?[[0,opening[0]],[opening[1],run]]:[[0,run]]
    for(const [start,end] of spans) {
      const count=Math.ceil((end-start)/1.23)
      for(let i=0;i<count;i++) {
        const u=start+(end-start)*i/count, v=start+(end-start)*(i+1)/count
        const h=high(u)-.64, steps=Math.ceil(h/.42)
        for(let j=0;j<steps;j++)box((u+v)/2,j*h/steps,0,v-u-.01,h/steps-.011,w-.062,pick(stone))
      }
    }
    if(opening)box((opening[0]+opening[1])/2,high(opening[1])-.82,0,opening[1]-opening[0]+.22,.52,w+.05,lintel)
  }
  part('八字桥直街 · 西坡',()=>place(-6.2,0,0,PI,()=>flight(17)))
  part('断河头 · 西南辅桥',()=>place(-4.6,0,1.6,-PI/2,()=>flight(14,[2.55,6.35])))
  part('金鉴溇 · 东南坡',()=>place(4.6,0,1.6,-PI/2,()=>flight(17.4,[4.5,7.8])))
  part('八字桥河沿 · 东北坡',()=>place(4.6,0,-1.6,PI/2,()=>flight(12.4)))
  part('桥头垂藤与老石缝中的苔藓',()=>{
    for(const s of [-1,1])for(let i=0;i<56;i++) {
      const x=s*(1.82+random()*1.28)
      const z=1.73+(random()-.5)*.19
      const length=random()**1.5*1.73*Math.min(1,(Math.abs(x)-1.82)*2.1)
      for(let j=0;j<4;j++)
        treeHead(x+.08*Math.sin(j),4.52-length*j/3,z,.17,.18,pick([0x4c722c,0x5a8a48,0x6a893c,0x416630]))
    }
  })
}

export function baziBridge({fleet}={}) {
  const m=quarter('八字桥 · 稽山河三街三河',1256)
  const {root,part,place,land,channel,quay,tree,pot,person,boat,pave,house,lane,box,tablet,beam,turn,random,pick}=m
  const blocks=[[-1,4.15,7.95],[1,6.1,9.4]]
  part('稽山河、断河头、金鉴溇',()=>{
    m.island(118,92)
    channel(8,92)
    for(const [sign,a,b] of blocks){
      for(const [lo,hi] of [[-46,a],[b,46]]) {
        place(sign*31.5,0,(lo+hi)/2,0,()=>land(55,hi-lo))
      }
      place(sign*31.5,0,(a+b)/2,PI/2,()=>channel(b-a,55))
      place(sign*8.45,0,-23,PI/2,()=>pave(45,8.65))
      place(sign*8.45,0,(46+b)/2,PI/2,()=>pave(46-b,8.65))
    }
    place(-31.5,0,0,0,()=>pave(55,6.65))
  })
  part('驳岸和石级河埠',()=>{
    for(const [s,a,b] of blocks){
      for(const [lo,hi] of [[-46,a],[b,46]])
        place(s*4,0,(lo+hi)/2,PI/2,()=>quay(hi-lo))
      for (const z of [a,b])place(s*31.5,0,z,0,()=>quay(54.8))
      for(const z of [-27,29])for(let j=0;j<5;j++)
        box(s*(3.96-.31*j),ground-.42-.218*j,z,.35,.36,4.1,pick(stone))
    }
  })
  crossing(m)
  part('东河沿 · 白墙灰瓦民居',()=>{
    for(const z of [-40,-29,-19,-8,1,15.2,25.8,37.5]){
      const w=z===1?7:z===37.5?12:8.9
      place(15.6,ground,z,-PI/2,()=>house(w,10,pick([1,1,2]),z===1?'shop':'home',z===-8||z===25.8))
    }
    for(const x of [29,42,53]) {
      lane(x,-21,46,-PI/2,8.7)
      lane(x,28,33,-PI/2,8.7)
    }
  })
  part('西河沿 · 旧宅、沿河人家',()=>{
    for (const z of [-39,-28,-16,20,30.5,40.1])
      place(-16.5,ground,z,PI/2,()=>house(9.3,9,pick([1,2]),'home',z===-16))
    for(const z of [-39,-26,-13,19,31,41])lane(-41,z,33,0,8)
    for(const x of [-51,-39,-27])place(x,ground,-7.62,0,()=>m.hall(11.15,6.3,6.6,3,true,true))
  })
  part('古树、盆花与巷灯',()=>{
    // 桥头步行净空：树冠与桥栏、屋檐保持至少约 2 m 的水平退距。
    tree(-18.5,13.5,11.2,false,true)
    tree(-18,-8.5,8.6,false,true)
    tree(12.5,34,8.2,true,true)
    tree(-13,-35,7.6,true,true)
    for(const s of [-1,1]) {
      for(const z of [-32,-21,26,39])pot(s*5.6,z)
      for(const z of [-34,-22,22,35]){
        box(s*6.6,ground,z,.125,4.2,.125,wood)
        beam([s*6.6,ground+4.13,z],[s*6.12,ground+4.13,z],.13,.125,wood)
        turn(s*6.12,ground+3.54,z,[[0,.13],[.42,.22]],6,0xf4d493)
        turn(s*6.12,ground+3.96,z,[[0,.35],[.17,.074]],6,wood)
      }
      for (const z of [-34,-23,-11,3,15,27,40])tree(s*28,z,random()*4.4+4.8)
      for (const z of [-39,-19,17,37])tree(s*40,z,random()*1.8+6.2)
    }
    for(const x of [-52,-34,-24])tree(x,11.7,6.6)
    place(10.48,0,1,-PI/2,()=>tablet('八字桥',0,ground+2.88,.35,.56))
  })
  // 手动漫游保留原有的系泊点。巡游的船以船心为原点，沿各自的河段行驶。
  if(fleet)fleet(m)
  else {
    part('乌篷船 · 1',()=>boat(-2.8,20,-PI/2-.05))
    part('乌篷船 · 2',()=>boat(2.7,-18,PI/2))
    part('乌篷船 · 3',()=>boat(-29.5,6,0))
  }
  part('桥上行人与河岸游客',()=>{
    if(fleet) {
      person(1.31,.91,deck+.059,true,{coat:0xe5ac49,shade:0xb83126,facing:-.49,step:.047,bag:false})
      person(-.49,-1.03,deck+.076,false,{coat:0x466e85,camera:true,facing:PI+.35,step:.065,bag:true})
      person(5.24,-.84,deck,false,{coat:0xc55b3d,facing:-1.92,step:.085})
    }else{
      person(.1,.87,deck+.078,true)
      person(-1.24,.77,deck+.057)
      person(5.24,.12,deck)
    }
    for (const z of [-29,-20,25,39])for(const s of [-1,1])person(s*(6.2+random()*2),z+random()*2)
    for(const x of [-28,-29,-32,-49,-51])person(x,random()*3-1.5)
  })
  part('八字桥直街 · 临河挑檐、花格窗和酒旗',()=>{
    // Storefronts occupy the threshold only. Keep both quay paths open.
    const shop = (w,sign) => {
      box(0,3.28,.48,w,.13,.22,0x382622)
      for(let j=0;j<32;j++){
        const x=w*((j+.5)/32-.5)
        beam([x,3.86,-.15],[x,3.41,1.02],w/32,.136,0x3d4446)
        beam([x,3.948,-.15],[x,3.496,1.02],.055,.08,j%3?0x606769:0x585e60)
      }
      for(const s of [-1,1]){
        for(let j=0;j<7;j++){
          const x=s*(w*.23+j*.31)
          box(x,.54,.25,.268,2.08,.12,0x513b31)
          box(x,.653,.317,.181,.69,.016,0x744939)
          box(x,1.49,.317,.197,.96,.016,0xb9ad8f)
          for(const h of [1.57,2.21])for(const a of [-1,1])
            beam([x-.103,h,.334],[x+.103,h+a*.17,.334],.027,.031,wood)
        }
        box(s*(w/2-.13),.13,.41,.18,3.23,.18,wood)
        box(s*(w/2-.13),0,.41,.31,.37,.32,0x84776a)
        beam([s*(w/2-.13),2.41,.43],[s*(w/2-.13),3.27,.91],.12,.13,wood)
      }
      box(0,3.02,.94,.091,.46,.101,wood)
      tablet(sign,0,2.91,.92,.49)
    }
    for(const x of [-51,-39,-27])place(x,ground,-4.47,0,()=>shop(10.72,x===-39?'酒':'茶'))
    for(const [s,z] of [[1,-19],[1,15.2],[1,37.5],[-1,20],[-1,-28]]){
      place(s>0?10.6:-12,ground,z,-s*PI/2,()=>{
        for(const a of [-1,1]){
          const x=3.72*a
          box(x,.01,.21,.21,3.16,.18,wood)
          box(x,.02,.21,.32,.32,.37,0x777375)
          beam([x,2.49,.24],[x,3.17,.72],.09,.085,wood)
          box(x,3.14,.56,.085,.103,1.04,wood)
          m.lantern(x,3.14,.91)
        }
        place(0,-ground,0,0,()=>{ for(const i of [-1,1])pot(i*2.88,.81) })
      })
    }
  })
  part('石壁老藤、桥下系缆和沿岸花盆',()=>{
    for(const s of [-1,1]){
      for(let j=0;j<29;j++) {
        const u=1.26+j*.082, y=4.45+.07*Math.cos(j*.91)
        const z=1.76+.05*Math.sin(j)
        const len=.26+.48*Math.sin(j*.56)**2
        beam([s*u,y,z],[s*(u-.08),y-len,z+.12],.014,.019,0x456236)
        for(let k=0;k<7;k++){
          const x=s*(u-.08*k/7),h=y-len*k/7
          m.treeHead(x+.066*Math.sin(k*3+j),h,z+k*.022,.079,.084,pick([0x749d47,0x43743c,0x486d38,0x799f53]))
        }
      }
      for(const z of [-41,-14,18,36]){
        const x=s*4.09
        box(x,ground,z,.234,.426,.245,0x817968)
        box(x,ground+.376,z,.334,.12,.324,0x9b9888)
        turn(x,ground+.22,z,[[0,.211],[.085,.211]],10,0xab8557)
      }
    }
    if(!fleet){
      beam([-4,ground+.25,18],[-2.69,.69,16.75],.043,.043,0x916d48)
      beam([-2.69,.69,16.75],[-1.39,.69,16.42],.043,.043,0x916d48)
    }
  })
  root.rotation.y=.2
  return root
}
