import { noise } from '../landscape.js'
import { reserved } from '../local-sites.js'
import { inside,touches } from '../street-plan.js'

const sin=Math.sin,cos=Math.cos,pi=Math.PI
const walls=[0xe6e0d4,0xe3decf,0xf2ede3,0xedebdd,0xd6d3c5]
const tiles=[0x484c51,0x51595e,0x414847,0x5d6064,0x50535a]

// 路网密集而缺建筑轮廓的城市用地。仅补背景民居，避让已知地块、河道和重点景区。
// 远景和行车段共用同一批房屋，任何一栋都不作为真实楼宇档案展示。
export function backLanes(plan) {
  const lots=[],{x,z,streets,streams,water,sites,storefronts,plots,cover}=plan
  if(!cover)return lots
  const angle=-Math.atan2(11,292),c=cos(angle),s=sin(angle)
  for(let j=-11;j<=11;j++) {
    const depth=j*25
    let along=-300+noise(j,z)*17
    for(let k=0;along<303;k++){
      const seed=Math.floor(noise(x+100*j,z+k)*61423)
      const r=n=>noise(seed,n)
      const behindShops=j===2&&along>9&&along<213
      const w=11.8+r(1)*7,d=7.1+r(2)*(behindShops?2.1:5.6)
      const row=depth+(r(3)-.5)*3+(behindShops?6:0)
      const center=along+w*.5
      const a=center*c+row*s,b=-center*s+row*c
      along+=w+2.1+r(4)*2.4+(k%5===4?7:0)
      if(r(5)<.15||Math.max(Math.abs(a),Math.abs(b))>305)continue
      const radius=Math.hypot(w/2,d/2)+1.8
      if(reserved((a+x)/1000,(b+z)/1000,radius/1000))continue
      if(cover(x+a,z+b)!==4)continue
      if(plots.some(([kind,ring])=>!['commercial','residential','retail'].includes(kind)&&inside(ring,a,b)))continue
      if(streets.some(p=>p.distance(a,b)<radius+p.half+3.2))continue
      if(streams.some(p=>p.distance(a,b)<radius+p.half+2.2))continue
      if(water.some(([ring])=>touches(ring,a,b,radius+2)))continue
      if(sites.some(p=>touches(p.ring,a,b,radius+1.5)))continue
      if(storefronts.some(ring=>touches(ring,a,b,radius+1.6)))continue
      const contour=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>
        [a+c*u*w/2+s*v*d/2,b-s*u*w/2+c*v*d/2])
      if(contour.some(([u,v])=>cover(x+u,z+v)!==4))continue
      const floors=r(6)<.18?1:r(6)<.8?2:3
      lots.push({a,b,w,d,angle,floors,seed,contour})
    }
  }
  return lots
}

// 院墙在民居朝南面，进深不足或邻接已知建筑时只做墙脚和门坪。
function yardSpace(plan,lots) {
  const {cover,x,z}=plan
  const blocked=[...plan.sites.map(p=>p.ring),...plan.storefronts,...lots.map(l=>l.contour)]
  return lot=>{
    const {a,b,d,w,angle}=lot
    const span=w/2-.49
    // 五点检查净空。院落进深限制在相邻两排民居之间。
    for(const depth of [7.25,4.6,2.4]) {
      const clear=[-span,-span/2,0,span/2,span].every(u=>{
        const v=d/2+depth
        const p=a+u*cos(angle)+v*sin(angle),q=b-u*sin(angle)+v*cos(angle)
        return cover(x+p,z+q)===4&&!reserved((x+p)/1000,(z+q)/1000,.002)&&!plan.wet(p,q)
          &&plan.streets.every(s=>s.distance(p,q)>s.half+3.5)
          &&plan.streams.every(s=>s.distance(p,q)>s.half+1.5)
          &&!blocked.some(r=>r!==lot.contour&&touches(r,p,q,1.85))
      })
      if(clear)return depth
    }
    return 1.45
  }
}

function courtyard(m,lot,depth) {
  const {box,face,turn,profile}=m
  const {w,d,seed}=lot
  const z=d/2,end=z+depth,h=1.54+noise(seed,75)*.51
  const pad=w/2+.76
  const floor=(a,b,c,e,y,color)=>face([[a,y,e],[c,y,e],[c,y,b],[a,y,b]],color)
  // 半米街坊底座和门前窄巷，不覆盖主路与实测水岸。
  floor(-pad,-z-.8,pad,end,.015,seed%3?0xb9b59e:0xc6c1ac)
  floor(-pad,end-.89,pad,end,.02,0xaaa691)
  floor(-w/2-.24,-z-.31,w/2+.24,z+.36,.023,0x8d8a79)
  if(depth<4)return
  if(seed%3!==1){
    for(const s of [-1,1]){
      const x=(w/2-.19)*s
      box(x,0,z+depth/2-.47,.23,h,depth-.86,0xe2ddcf)
      box(x,h,z+depth/2-.46,.43,.18,depth-.73,0x414c52)
      const length=w/2-1.46
      box(s*(1.24+length/2),0,end-.92,length,h-.21,.24,0xf1eddd)
      box(s*(1.24+length/2),h-.21,end-.92,length+.18,.145,.39,0x4d5351)
    }
    box(0,0,end-.94,2.47,2.25,.15,0x563a32)
    profile([[-1.48,2.25],[1.48,2.25],[1.03,2.66],[-1.03,2.66]],end-.94,1.25,0x464f55)
  }
  if(seed%2===1||depth>6){
    const x=(w*.26)*(seed%5<2?1:-1),q=z+depth*.43
    const size=.92+noise(seed,98)*.36
    box(x,.017,q,.21,3.63,.24,0x584335)
    for(let i=0;i<3;i++){
      const dx=(i-1)*.78
      turn(x+dx,2.3+(i===1?.72:0),q+.32*cos(i*3),[[0,.47],[.89,size],[1.84,.61]],6,
        [0x617e46,0x71873d,0x41694c][i])
    }
  }
}

export function drawLanes(w,plan) {
  const {part,box,profile,place,face}=w
  const lots=backLanes(plan)
  plan.lanes=lots.map(l=>l.contour)
  if(!lots.length)return
  const yard=yardSpace(plan,lots)
  part('里弄院坪与园木 · 街坊示意',()=>{
    for(const lot of lots)place(lot.a,.94,lot.b,lot.angle,()=>courtyard(w,lot,yard(lot)))
  })
  part('背街民居与巷墙 · 街坊示意',()=>{
    for(const {a,b,w,d,angle,floors,seed} of lots){
      const h=floors*3.11,wall=walls[seed%5],roof=tiles[Math.floor(seed/7)%5]
      place(a,.94,b,angle,()=>{
        const rise=d*(.14+noise(seed,37)*.073)
        box(0,0,0,w,h,d,wall)
        place(0,0,0,pi/2,()=>profile([[-d/2-.49,h-.11],[d/2+.49,h-.11],[0,h+rise]],0,w+.2,roof))
        box(0,h+rise-.1,0,w+.48,.25,.26,0x40484d)
        for(const side of [-1,1]){
          const z=side*(d/2+.02),u=side*(w/2-.145)
          // 山墙封火与小青瓦压顶。
          box(u,h-.27,0,.29,.89,d+.25,wall)
          box(u,h+.56,0,.39,.17,d+.39,roof)
          if(seed%4===0){
            box(u,h+.65,0,.29,.53,d*.63,wall)
            box(u,h+1.13,0,.42,.16,d*.63+.2,roof)
          }
          for(let j=0;j<floors;j++)for(let i=-1;i<=1;i++){
            const mid=i*w*.29,span=w*.088,lo=j*3.11+(j||i ? .97 : .02)
            const hi=j*3.11+2.42
            face([[mid-side*span,lo,z],[mid+side*span,lo,z],[mid+side*span,hi,z],[mid-side*span,hi,z]],
              j||i?0x465456:0x563725)
          }
        }
      })
    }
  })
}
