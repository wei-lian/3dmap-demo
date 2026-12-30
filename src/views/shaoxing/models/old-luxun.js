import { quarter, ground, stone, slate, white, wood, ink } from './old-quarter.js'
import { screenWall } from './old-ink.js'
import { studyDetail } from './study-detail.js'

const { PI }=Math
// Plan origin 120.5815°E, 29.99488°N. Local x follows Lu Xun Middle Rd.
// 绍兴市文旅局《绍兴鲁迅故居（含三味书屋、周家老台门）》
// https://sxwg.sx.gov.cn/art/2020/7/24/art_1651021_34350345.html
// 门第、进数、朝向及文保用地面积采用上文。区内点位、街河走向参考
// OpenStreetMap，立面参照市文旅局、纪念馆照片与用户提供的 720 云入口全景。
// 下列建筑进深、檐口标高、非保护建筑与里巷细节是按照片推定的模型尺寸。


function gate(m,w,x,z,text) {
  const {place,box,tablet,roof,lantern,pot,turn}=m
  place(x,ground,z,0,()=>{
    const charcoal=0x343033, wall=0xb9bdb6
    box(0,0,-.32,w,4.08,.64,wall)
    box(0,0,0,w,.37,.25,slate)
    for(const s of [-1,1]) {
      box(s*3.1,0,.03,.41,4.36,.82,0xaaa99e)
      box(s*3.1,3.58,.42,.46,.39,.68,0x928e80)
      box(s*3.1,3.99,.62,.51,.41,1.03,wall)
      box(s*1.88,0,.17,1.51,3.97,.38,ink)
      for(let i=0;i<23;i++)box(s*1.88,.27+i*.159,.36,1.49,.019,.021,0x626966)
      box(s*.564,.16,.07,1.11,3.29,.15,charcoal)
      // 拼板门、铜铺首、包角和青砖错缝。
      for(let i=0;i<6;i++){
        const px=s*(.097+i*.187)
        box(px,.32,.148,.175,2.77,.038,i%2===1?0x342d2b:0x382f2e)
        for(const h of [.54,2.88])box(px,h,.178,.029,.03,.019,0xba965c)
      }
      for(const h of [.32,2.97])box(s*.56,h,.167,1.1,.102,.04,0x231f20)
      for(let j=0;j<21;j++)for(const u of [1.38,1.89]){
        box(s*(u+(j%2)*.25),.29+j*.159,.367,.015,.14,.012,0x646966)
      }
      box(s*.222,1.384,.179,.22,.28,.025,0x6d5331)
      for(let j=0;j<12;j++){
        const point=a=>[s*.222+.081*Math.cos(a),1.396+.075*Math.sin(a),.243]
        m.beam(point(j*PI/6),point((j+1)*PI/6),.022,.018,0xc19e58)
      }
      for(let j=0;j<4;j++)
        box(s*3.1,3.36+j*.134,.35+j*.08,.44,.1,.34,0xa39e91)
      turn(s*.22,1.46,.208,[[0,.069],[.12,.056]],8,0xa58145)
      lantern(s*2.07,4.12,.81,true)
    }
    box(0,0,.59,6.13,.14,1.27,0xd3c8b6)
    box(0,.13,.38,5.86,.18,.86,0xdbd2c0)
    roof(4.13,w+.25,2.35,.68,.21,true)
    place(0,0,.48,0,()=>roof(4.45,7.42,2.74,.82,.31,true))
    tablet(text,0,3.48,.75,.56)
    box(0,3.927,.63,5.67,.18,.31,0x46342a)
    for(let j=-11;j<=11;j++){
      box(.231*j,4.13,1.38,.12,.15,.51,0x47484b)
      box(.231*j,4.31,1.54,.146,.087,.32,0x71716b)
    }
    for(let j=-12;j<=12;j++){
      m.beam([j*.235,4.32,1.71],[j*.235+.116,4.39,1.77],.074,.072,0x444c50)
    }
  })
  for(const i of [-1,1])for(const dx of [3.72,w/2-.48])pot(x+i*dx,z+1.07)
}

function homes(m) {
  const {place,hall,part,fence,tree,box,tablet,pave,random,pick,treeHead,turn}=m
  // 22.5 × 50 m plot, six south-facing courtyards. West strip 11.6 × 50 m.
  part('周家新台门 · 西轴六进 · 桂花明堂',()=>{
    for(const [z,d,h,bays] of [[32,4,3.52,3],[24,4.2,3.7,3],[15,5.8,6.31,3],[5,5.24,6.3,2],[-3,4.21,3.44,3],[-10,4.55,3.69,3]]) {
      place(-58,ground,z,0,()=>hall(10.54,d,h,bays,z!==32))
      place(-46.8,ground,z,0,()=>hall(9.8,d,h-.1,3))
    }
    for(const x of [-63.8,-52.2,-41.3])fence(x,10.5,49,PI/2,3.5)
    tree(-61,20,4.5)
    tree(-54.6,20,4.3)
    gate(m,16.9,-58,35.5,'鲁迅故居')
  })
  part('百草园 · 菜畦、石井、短泥墙与皂荚树',()=>{
    // Garden, 40 × 50 m. The approach is kept clear up to the sixth gate.
    box(-57,ground,-83,40,.025,50,0x9ea768)
    box(-57,ground,-36,34,.03,44,0xa7ad71)
    box(-57,ground+.03,-40,2.36,.03,52,0xd6caad)
    box(-77,ground,-83,.47,1,50,0xb49370)
    box(-57,ground,-108,40,1,.45,0xab8c69)
    box(-37,ground,-83,.41,1,50,0xa48266)
    for(let i=0;i<4;i++)for(let j=0;j<5;j++) {
      const x=-71+i*9.26, z=-102+j*8.9
      box(x,ground+.05,z,7.1,.12,7.31,pick([0x9d7a46,0x9f834c,0x97723e]))
      for(let k=0;k<5;k++){
        const c=pick([0x99ad4c,0x6b9e39,0x7ea934,0x5a913c])
        box(x,ground+.17,z+(k-2)*1.34,6.84,.15,.83,c)
        for(let n=0;n<3;n++)treeHead(x+random()*5.7-2.85,ground+.35,z+(k-2)*1.34,.55,.33,c)
      }
    }
    for(const [x,z,h] of [[-74,-89,10.5],[-40,-76,10],[-50,-63,16],[-70,-64,11],[-64,-23,7],[-50,-31,7],[-66,-42,9],[-47,-51,8]])tree(x,z,h,false,z < -60)
    turn(-61,ground,-61,[[0,.92],[.62,.92],[.71,1.03],[.84,1.03]],12,0x8d8b7b)
    turn(-61,ground+.839,-61,[[0,.71],[.005,.71]],12,0x37433d)
    box(-54,ground,-59,3.21,1.77,.27,0x85817a)
    box(-54,ground,-59,3.43,.18,.51,0x625f54)
    for(const s of [-1,1])for(let j=0;j<13;j++){
      const x=-57+s*(1.52+.083*Math.sin(j)),z=-58.4+j*2.87
      box(x,ground,z,.12,.67,.13,0x926a42)
      if(j<12)m.beam([x,ground+.51,z],[-57+s*(1.52+.083*Math.sin(j+1)),ground+.51,z+2.87],.068,.068,0xb99c66)
    }
    for(const z of [-106,-105])for(let i=0;i<9;i++)treeHead(-74+i*4,ground+1.06,z,2.1,1.29,pick([0x648440,0x84a24c,0x628944]))
    m.lettering('百草园',-54,ground+.98,-58.85,.76,0xc4ae86)
  })
  // Four main buildings and side galleries. 37.5 × 64 m, about 2400 m².
  part('周家老台门 · 德寿堂、香火堂、七开间座楼和东西厢楼',()=>{
    for(const [z,w,d,h,n] of [[31,36,5.4,3.82,7],[15.3,21.1,11.74,5.4,5],[-5,21.7,11.8,5.8,5],[-22.9,29,10,6.9,7]]) {
      place(71,ground,z,0,()=>hall(w,d,h,n,z!==31))
    }
    for(const s of [-1,1]){
      place(71+s*14.91,ground,6.2,-s*PI/2,()=>hall(39.71,6.1,6.72,s>0?9:7,true))
      fence(71+s*18.75,4,64,PI/2,3.52)
      for(const z of [24.8,4.37,-14])tree(71+s*8,z,5.75)
    }
    place(71,0,24.91,0,()=>pave(19,5.4))
    tablet('德寿堂',71,ground+3.51,21.68,.7)
    fence(71,-28,37.5)
    gate(m,37.5,71,36,'鲁迅祖居')
  })
}

function school(m) {
  const {place,box,turn,hall,tablet,tree,part,fence,pot,roof}=m
  part('寿家台门 · 坐东朝西的三味书屋',()=>{
    for(const x of [-4,32])fence(x,92,42,PI/2,2.4)
    fence(14,113,36)
    for(const x of [4,23])place(x,ground,75,PI,()=>hall(14,5,3.64,3,true))
    place(9,ground,106,0,()=>hall(22.5,7.5,3.6,5,true))
    tree(3,86,8.3)
    tree(29,84,9.1)
    tree(29,101,7.2)
    for(const z of [89,96,102])tree(29,z,3.44)
    pot(16,87);pot(16,101)
    place(12,0,94,PI/2,()=>m.pave(16,11,1.14))
    place(22,ground,94,-PI/2,()=>{
      box(0,0,0,12,.27,7.76,slate)
      box(0,.27,0,11.8,.09,7.62,0xaf9573)
      box(0,.35,-3.56,12,4.18,.25,white)
      box(0,.36,-3.4,4.7,3.65,.15,0x77513c)
      box(0,.58,-3.29,2.04,2.18,.09,0xd7c7a0)
      tablet('三味书屋',0,3.19,-3.14,.66)
      // 松鹿图、先生的八仙桌和窗边的学生课桌
      const brush=(x,y,u,v,width=.027,color=ink)=>{
        m.beam([x,y,-3.20],[u,v,-3.20],.018,width,color)
      }
      brush(-.66,.74,-.34,1.66,.12)
      brush(-.34,1.66,-.53,2.35,.08)
      for(let i=0;i<4;i++){
        const s=i%2===0?1:-1, h=1.59+i*.22
        brush(-.38,h,-.38+s*.42,h+.17,.045)
        brush(-.39+s*.42,h+.2,-.31+s*.47,h+.29,.18,0x56614d)
      }
      brush(.05,1.34,.52,1.36,.22,0x8a5c38)
      brush(.45,1.36,.58,1.78,.102,0x8a5c38)
      brush(.58,1.78,.41,1.78,.082,0x8a5c38)
      for(const s of [-1,1]) {
        brush(.6,1.76,.6+s*.1,2.05,.018)
        brush(.63,1.83,.6+s*.17,1.97,.016)
        for(const x of [.09,.43])brush(x,1.32,x+s*.06,.93)
        box(s*1.55,.79,-3.28,.32,2.5,.16,ink)
        box(s*1.55,.87,-3.19,.24,2.34,.035,0x986b42)
      }
      for(const s of [-1,1]){
        box(s*5.92,.35,0,.21,4.18,7.4,white)
        box(s*4,.35,3.37,3.98,.81,.19,wood)
        for(let i=0;i<12;i++)box(s*(2.32+.279*i),1.14,3.37,.064,2.57,.081,wood)
        for(const h of [1.18,1.61,3.18,3.62])box(s*4,h,3.37,3.98,.096,.17,wood)
        for(const dx of [2,5.76])box(s*dx,.36,3.38,.24,4.21,.25,wood)
      }
      box(0,3.7,3.37,12,.61,.27,wood)
      for(const s of [-1,1]) {
        for(let j=0;j<6;j++) {
          const u=s*(2.37+.648*j)
          box(u,.52,3.48,.57,.47,.063,0x704631)
          box(u,.579,3.514,.47,.34,.024,0x563426)
          for (const h of [1.383,3.407])for(const d of [-1,1])
            m.beam([u-.251,h-.193*d,3.445],[u+.251,h+.193*d,3.445],.043,.031,wood)
        }
        for (let j=0;j<4;j++)box(s*2,3.45+j*.142,3.47+j*.117,.36,.19,.45,0x693f2b)
      }
      for(let i=0;i<18;i++)box(0,.354,(i-8.5)*.417,11.7,.013,.396,i%2?0xa98968:0xb29171)
      for(let i=0;i<36;i++)box((i-17.5)*.322,3.833,0,.091,.29,7.22,0x633e2b)
      box(0,.01,3.98,3.87,.17,.69,0xbbb6a6)
      box(0,3.8,0,12,.53,7.66,wood)
      roof(4.35,13.1,9.52,1.69,.13,true)
      const desk=(x,z,w,d,front)=>{
        for(const s of [-1,1])for(const k of [-1,1])
          box(x+s*(w/2-.12),.34,z+k*(d/2-.11),.084,.71,.082,wood)
        box(x,1,z,w,.16,d,0x804e2e)
        box(x,.838,z,w-.084,.17,d-.062,0x79492f)
        box(x,.854,z+d/2-.009,w-.214,.123,.042,0x593725)
        box(x,.901,z+d/2+.023,.102,.03,.033,0xc39a58)
        box(x,1.16,z,.39,.04,.26,0xdad0ac)
        for(let j=0;j<6;j++)box(x+.048*j-.12,1.2,z,.013,.003,.171,ink)
        if(x<0&&z<0){
          for(const h of [.187,.217,.247,.274])box(x+.501,1.16,z+h,.116,.004,.008,ink)
          for(const dx of [-.049,.049])box(x+.501+dx,1.16,z+.214,.008,.005,.062,ink)
          box(x+.501,1.16,z+.274,.008,.005,.066,ink)
        }
        box(x,.35,z+front*.74,.61,.46,.51,wood)
        box(x,.76,z+front*.98,.63,.78,.081,wood)
      }
      desk(0,-1.55,1.92,1.12,-1)
      for(const s of [-1,1])for(const x of [2.67,4.71])
        for(const z of [-2.24,-.1,1.85])desk(s*x,z,1.34,.65,1)
      turn(-.68,1.16,-1.48,[[0,.091],[.19,.1]],8,0x282723)
      studyDetail(m)
    })
  })
}

export function luxunQuarter({roadView=false}={}) {
  const m=quarter('鲁迅故里 · 台门、书屋与百草园',1881)
  const {root,part,place,box,beam,person,tree,pave,lane,quay,boat,lantern,pick,hall,pot,random}=m
  part('鲁迅中路 · 石板街和滨水码头',()=>{
    m.island(278,234)
    place(0,0,-30.5,0,()=>m.land(278,173))
    place(0,0,92,0,()=>m.land(278,50))
    place(0,0,61.5,PI/2,()=>m.channel(11,278))
    for(const z of [56,67])place(0,0,z,0,()=>quay(277.9))
    place(0,0,42,0,()=>pave(278,11.6,2.13))
    place(120,0,14,PI/2,()=>pave(44,37.5,2.21))
    place(0,0,-14,PI/2,()=>pave(100,5.3,2.03))
    for(const x of [-87,13,83]) {
      box(x,ground,61.5,4.75,.34,12.14,slate)
      for(let i=0;i<3;i++)box(x+(i-1)*1.49,ground+.34,61.5,1.47,.12,12.21,0xbeb39f)
      for(const s of [-1,1]){
        for(let j=0;j<5;j++)box(x+s*2.22,ground+.41,55.63+2.93*j,.19,.79,.19,pick(stone))
        box(x+s*2.22,ground+.99,61.5,.19,.12,12.1,0xbcb09e)
        box(x,ground,61.5+s*6.49,4.7,.22,.88,0xb2a893)
      }
    }
    for(const x of [-69,-26,23,68])for(let j=0;j<6;j++)
      box(x,.77-j*.16,56.1+j*.33,4.29,.32,.38,pick(stone))
  })
  homes(m)
  school(m)
  screenWall(m)
  part('鲁迅故里入口 · 游客服务处',()=>{
    place(96,ground,4,PI/2,()=>hall(26.1,9.3,7.6,7,true))
    for(let j=0;j<7;j++)lantern(101.28,ground+6.95,-7+3.58*j,true)
    for(let i=0;i<9;i++){
      const z=15-i*2.72
      box(114,ground+1.05,z,20,.07,.071,wood)
      box(114,ground+.14,z,20,.052,.052,wood)
      for(let j=0;j<13;j++)box(104+1.665*j,ground,z,.05,1.08,.05,wood)
    }
    for (const z of [-7,0,7,13,17])pot(103,z)
    for(const z of [18.8,20.1,34.3,34.97])person(103.6+random()*.69,z)
    // Keep the entire canopy behind the relief even at its widest spread.
    tree(93.5,21,10.31,false,true);tree(93.5,31,10.72,false,true)
    place(101,ground,4,PI/2,()=>{
      // 游客服务处外挑式过廊与木格扇
      box(0,4.06,.43,26.62,.27,.23,wood)
      box(0,3.38,.67,26.62,.23,.22,wood)
      for(let j=0;j<90;j++){
        const x=(j-44.5)*.294
        beam([x,4.04,-.43],[x,3.62,1.17],.294,.16,0x44484b)
        beam([x,4.154,-.43],[x,3.731,1.17],.067,.096,0x54585d)
      }
      for(let i=0;i<7;i++) {
        const x=(i-3)*3.728
        box(x,4.05,-.15,3.4,1.89,.137,0x754635)
        for(let j=0;j<16;j++)box(x+(j-7.5)*.201,4.24,-.092,.088,1.48,.164,0x542f25)
        for(let j=0;j<5;j++)box(x,4.24+j*.363,-.055,3.29,.06,.143,0x563528)
      }
    })
  })
  part('纪念馆、里弄及滨河商铺',()=>{
    for(const z of [-18,-2,14,28])place(26,ground,z,0,()=>hall(37,z===28?10:12,6.95,7,z===28))
    for(const x of [-34,-22,-10])place(x,ground,30.5,0,()=>hall(11.3,8.2,6.9,3,true,true))
    for(const x of [-126,-110,-94,-78])place(x,ground,27.41,0,()=>hall(14.61,10,5.8,3,true,true))
    for(const x of [-107,-60,-16,56,103])lane(x,52.06,26,PI,5.14)
    for(const x of [-110,-54,66,111])lane(x,77,x===66?49:40,PI,11)
  })
  part('街坊的屋脊与背巷',()=>{
    for(const z of [-103,-82,-55,-30,-5,10])lane(-108,z,50,0,11)
    for(const z of [-103,-82,-55,-36,-16,6,18])lane(-21,z,31,0,8)
    for(const z of [-104,-84,-58,-38])lane(69,z,118,0,11)
    for(const z of [-16,-26])lane(114,z,35,0,7)
    for(const z of [94,108])for(const x of [-70,84])lane(x,z,x<0?118:87,0,9)
  })
  part('水岸香樟、垂柳与街景',()=>{
    for(const [lo,hi] of [[-113,-103],[-85,-76],[-61,-45],[-39,-32]]) {
      for(const z of [lo,hi])for(let x=3;x<123;x+=13)tree(x,z,random()*4+6)
    }
    for(const z of [-97,-72,-45,-22,3,24,86,101]){
      // 在中兴中路停车观察时，把入口前一棵香樟退向服务处一侧，保持景墙正面可见。
      for(const x of [-134,-79,134])tree(x,roadView&&x===134&&z===3?-6:z,random()*5+5)
    }
    for(const x of [-132,-90,-77,-42,-30,4,33,73,123])tree(x,52,6+random()*3,[-90,-42,33,123].includes(x))
    for(const x of [-131,-91,-78,-35,-15,39,95,132])tree(x,68.9,7+random()*4)
    for(const x of [-89,-42,1,47,95,132])tree(x,36.82,6+random()*3,false,x===95||x===132)
    for(let i=0;i<45;i++) {
      const x=random()*258-129
      // Keep a clear sightline between the south bank and each stone gate.
      if(Math.abs(x+57)>5 && Math.abs(x-71)>5)person(x,38+random()*8,ground+.024,i%7===0)
    }
    for (const z of [-64,-46,-22,2,17,29])person(0,z)
    for(const x of [-106,-50,-21,7,43,69,98])person(x,49)
    for(const x of [-120,-75,-31,2,30,63,110])boat(x,61.32+random()*2,(x>0?PI:0)+random()*.05)
    for(const x of [-105,-72,-18,4,28,50,95]) {
      box(x,ground,37,.147,4.6,.147,wood)
      beam([x,ground+4.61,37],[x,ground+4.48,37.85],.11,.136,wood)
      lantern(x,ground+4.44,37.78)
    }
  })
  root.rotation.y=-.067
  return root
}
