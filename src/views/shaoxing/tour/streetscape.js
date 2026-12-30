import { drawLanes } from './back-lanes.js'

const ink=0x263941, stone=0xc1bfb3, wood=0x634132, red=0xbf3427, linen=0xe8d6ad
const angle=Math.atan2(-11,292)
const center=x=>(x+11)*11/292
const signs=[49,151]
export const cycleLine=x=>center(x)+7.62
export const keepClear=(x,z,r)=>(x>11&&x<226&&Math.abs(z-cycleLine(x))<r+.47)||
  (Math.abs(z-center(x)+5.58)<r+2.6&&signs.some(a=>x>=a-4&&x<=a+10))

// 街面补景均为示意。沿源道路的本地坐标放置，不改变道路中心线。
function storefront(w,index) {
  const {box,beam,turn,inscribe,pick}=w
  const color=pick([0xf4efde,0xe9e4d5,0xf0ebe2]), sign=pick([0x3d4344,0x723526,0x365657])
  const h=6.05+index%3*.22
  box(0,0,-4.23,8.4,h,8.4,color)
  box(0,.03,0,8.4,.38,.16,0x78756f)
  for(const side of [-1,1]){
    for(let k=0;k<5;k++) {
      box(0,h+k*.19,-4.22+side*(4.32-k*.94),8.58,.23,1.25,0x43494c)
    }
    box(side*4.07,h-.27,-4.35,.21,1.21,8.62,color)
    box(side*4.07,h+.89,-4.35,.33,.15,8.8,ink)
    box(side*4.07,h+.87,-4.3,.31,.56,4.7,color)
    box(side*4.07,h+1.39,-4.3,.39,.16,4.95,ink)
    box(side*4.07,.15,.22,.22,3.4,.22,wood)
    box(side*4.07,.01,.22,.35,.32,.35,stone)
    beam([side*4,2.7,.22],[side*3.16,3.55,.22],.12,.11,wood)
  }
  box(0,h+.86,-4.3,8.71,.34,.42,ink)
  box(0,3.6,.39,8.39,.19,1.44,ink)
  for (let i=-3;i<=3;i++) {
    const x=i*1.055
    box(x,.06,.07,1.04,2.84,.14,wood)
    box(x,.85,.16,.91,1.88,.065,i%2?0x617a7d:0x47656b)
    for(const side of [-1,1])box(x+side*.157,.86,.22,.038,1.93,.05,wood)
    for(let j=0;j<3;j++)box(x,2.23+j*.17,.23,.98,.037,.055,wood)
  }
  for(const x of [-2.16,0,2.16]){
    box(x,4.02,.04,1.79,1.53,.1,wood)
    box(x,4.14,.11,1.56,1.28,.08,0x3d575d)
    for(let i=-2;i<=2;i++)box(x+.248*i,4.08,.17,.043,1.39,.052,wood)
    box(x,4.98,.17,1.63,.062,.06,wood)
    box(x,3.95,.18,1.93,.085,.36,0x98938a)
  }
  box(0,2.72,.36,4.41,.97,.23,linen)
  box(0,2.77,.5,4.31,.87,.08,sign)
  const text=['越州茶馆','书坊','水巷客栈','会稽笔庄','绍兴黄酒','越地小吃','墨香堂','兰亭书画','乌篷茶舍','绸庄'][index%10]
  inscribe(text,0,3.205,.554,text.length*.71,.61)
  for(const side of [-1,1]){
    const x=side*3.18
    turn(x,2.42,.85,[[0,.22],[.14,.35],[.54,.35],[.69,.19]],10,red)
    turn(x,2.23,.85,[[0,.04],[.21,.065],[.235,.15]],8,0xe8b538)
    box(x,3.1,.85,.032,.56,.032,ink)
  }
}

function facades(w,plan) {
  const {place,part,box,turn}=w
  const storefronts=[]
  function shop(x,z,yaw,index) {
    const c=Math.cos(yaw),s=Math.sin(yaw)
    storefronts.push([[-4.2,0],[4.2,0],[4.2,-8.4],[-4.2,-8.4]]
      .map(([u,v])=>[x+u*c+v*s,z-u*s+v*c]))
    place(x,.964,z,yaw,()=>storefront(w,index))
  }
  plan.storefronts=storefronts
  part('鲁迅中路 · 沿街商铺',()=>{
    for(const [from,count] of [[20,9],[172,7]]) for(let i=0;i<count;i++) {
      const x=from+i*8.45
      shop(x,center(x)-9.42,angle,i)
    }
    for(let i=0;i<11;i++){
      const z=-16-i*8.45
      shop(13-z*.051,z,angle+Math.PI*1.5,i+2)
    }
    for(let i=0;i<24;i++) {
      const x=14+i*8.45
      shop(x,center(x)+33.5,angle+Math.PI,i+5)
    }
  })
  part('沿河石栏与慢行道',()=>{
    for (let i=0;i<92;i++) {
      const x=10+i*2.34
      place(x,.943,center(x)+10.6,angle,()=>{
        box(0,0,-1.57,2.365,.018,4.5,0xd1ccba)
        box(0,0,0,.25,.93,.25,stone)
        turn(0,.92,0,[[0,.17],[.093,.14],[.19,.045]],8,stone)
        for(const y of [.17,.71])box(1.17,y,0,2.34,.11,.155,stone)
        box(1.17,.29,0,2.15,.36,.08,stone)
        box(1.17,.34,-.065,1.86,.25,.06,0xada99b)
      })
    }
  })
}

function junction(w) {
  const {part,place,box,turn,inscribe,beam}=w
  const paint=0xf2eedf
  part('路口标线与过街带',()=>{
    place(-5,1.042,.15,-.051,()=>{
      box(0,0,0,21,.005,172,0x667178)
      for(const side of [-1,1]){
        box(0,.005,side*48,.23,.008,76,0xf2be53)
        box(side*10,.007,side*48,.15,.008,76,paint)
        box(-side*10,.007,side*48,.15,.008,76,paint)
        for(let i=0;i<9;i++)for(const k of [-1,1])box(k*5.08,.008,side*(14+8*i),.137,.008,3.8,paint)
        for(let i=-9;i<=9;i++)box(i,.012,side*8,.52,.009,3.16,paint)
      }
    })
    place(0,1.07,center(0),angle,()=>{
      for(let i=-3;i<=3;i++)box(9,0,i,3.26,.015,.51,paint)
      box(12.5,0,-1.89,.32,.01,3.54,paint)
      for(let i=0;i<3;i++) {
        box(22+i*42,0,-1.74,3.2,.012,.24,paint)
        box(20.5+i*42,0,-2.26,.24,.012,1.23,paint)
        for(const side of [-1,1])place(20.5+i*42+side*.22,0,-2.64,side*.63,()=>box(0,0,0,.19,.012,.94,paint))
      }
    })
  })
  part('中兴中路 · 路口信号与指路牌',()=>{
    place(10.2,.96,-9.75,Math.PI/2,()=>{
      turn(0,0,0,[[0,.23],[.6,.18],[.78,.116],[6.3,.095]],8,ink)
      beam([0,6,0],[-9,6,0],.14,.15,ink)
      box(-7.2,5.43,.08,2.14,.79,.22,0x17282d)
      for(const x of [-7.84,-7.2,-6.56]){
        const lens=Array.from({length:16},(_,i)=>[x+.224*Math.cos(i*Math.PI/8),5.825+.224*Math.sin(i*Math.PI/8)])
        w.profile(lens,.227,.072,x===-6.56?0x4ae9b6:0x354c52)
        box(x,6.062,.303,.476,.038,.258,0x17282d)
      }
      box(-1.28,3.42,.08,3.02,.92,.17,0xe4e4d9)
      box(-1.28,3.463,.18,2.94,.84,.056,0x147697)
      inscribe('中兴中路',-1.28,3.88,.22,2.49,.55)
    })
    for(const x of signs)place(x,.96,center(x)-5.58,Math.PI/2,()=>{
      turn(0,0,0,[[0,.18],[.24,.11],[3.85,.074]],8,ink)
      box(0,2.36,0,4.13,1.44,.17,0xeee7ca)
      box(0,2.405,.09,4.05,1.35,.082,0x79462f)
      inscribe('鲁迅故里',-.39,3.08,.14,2.86,.88)
      inscribe('↑',1.45,3.08,.14,.69,.7)
    })
    for(let i=0;i<13;i++)for(const k of [-1,1]){
      const x=21+i*14.8
      if(k<0&&signs.some(s=>x>s-3&&x<s+12))continue
      place(x,.96,center(x)+k*6.16,angle,()=>{
        turn(0,0,0,[[0,.154],[.57,.11],[6,.069]],8,ink)
        beam([0,5.54,0],[0,6.22,-k*1.32],.094,.11,ink)
        box(0,6.14,-k*1.75,.39,.17,1.1,ink)
        box(0,6.1,-k*1.75,.325,.056,1,0xffefc8)
        if(i%2)return
        box(.46,2.9,0,.842,1.87,.08,red)
        inscribe('绍兴',.46,3.835,.046,.73,.47)
      })
    }
  })
}

export function dressStreet(w,plan){
  facades(w,plan)
  drawLanes(w,plan)
  junction(w)
}

