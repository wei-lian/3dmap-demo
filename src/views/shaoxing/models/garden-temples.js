import { field, tile } from './garden-land.js'
import { stoneGray, trim, vermilion, wood } from './garden-buildings.js'
const east = -Math.PI/2
const sides = [-1,1]
function altar(m,x,z) {
  const { layer,local,rod,box,stone } = m
  const bronze = 0x52675a
  layer('礼器',()=>local(x,.85,z,0,()=>{
    box(0,0,0,3.4,.28,3.4,stoneGray,trim)
    for(let i=0;i<3;i++) {
      const a=2*i*Math.PI/3
      rod([Math.sin(a),.28,Math.cos(a)],[.68*Math.sin(a),1.33,.68*Math.cos(a)],.17,bronze,.26)
    }
    rod([0,1,0],[0,1.63,0],.81,bronze,1.23,20)
    rod([0,1.62,0],[0,2.15,0],1.21,bronze,1.54,12)
    rod([0,2.15,0],[0,2.19,0],1.24,0x322d24,1.24,12)
    for(const s of sides) {
      for(const i of sides)box(i*.41,2.11,s*1.24,.19,.68,.22,bronze)
      box(0,2.76,s*1.24,1,.18,.22,bronze)
    }
    for(const h of [1.21,1.63,2.03])rod([0,h,0],[0,h+.072,0],h*.6+.32,0xab904f,h*.6+.32,28)
    for(let j=0;j<30;j++)local(0,0,0,j*Math.PI/15,()=>box(0,1.69,1.345,.143,.26,.14,0x927748))
  }))
}

// 根据各殿的祭祀或陈设功能配置檐下构件。彩绘、雕饰为示意。
function front(m,style,w,d,h) {
  const {box,rod,stone,lantern}=m
  const yu=style==='yu',cao=style==='cao'
  const gold=0xe0b265,accent=yu?0x28675e:cao?0x80452b:0x513027
  const z=d/2,step=w/5
  for(let j=0;j<=5;j++){
    const x=(j-2.5)*step
    for(let i=0;i<4;i++) {
      const y=h-1.31+i*.248
      box(x,y,z+.21,.52+i*.45,.21,.66+i*.14,i%2?accent:wood)
      box(x,y,z+.57,.19,.16,.61+i*.21,accent)
      for(const s of sides)box(x+s*(.21+i*.21),y+.12,z+.46,.2,.21,.26,gold)
    }
    for(const s of sides) {
      rod([x,h-1.98,z],[x+s*1.22,h-.45,z],.113,accent,.14,7)
      stone(x+s*.54,h-1.03,z+.17,.28,.29,.22,gold)
    }
    for(const y of [.36,.56,h-1.83])rod([x,y,z],[x,y+.093,z],.218,gold,.218,12)
    if(cao)lantern(x,h-1.03,z+1.18)
    if(j===5||j===2)continue
    const u=x+step/2
    box(u,h-.83,z+.27,step-.24,.52,.24,accent)
    for(let i=-5;i<=5;i++){
      const t=u+i*.289
      stone(t,h-.59+.103*Math.cos(i*1.4),z+.42,.12,.088,.062,gold)
    }
    for(const s of sides) {
      const t=u+s*1.47
      rod([t,h-.14,z+1.19],[t,h-.91,z+1.19],.015,gold)
      rod([t,h-1.09,z+1.19],[t,h-.83,z+1.19],.166,0xa58842,.086,10)
      stone(t,h-1.18,z+1.19,.062,.105,.065,gold)
    }
  }
  if(!cao)for(const s of sides) {
    const stoneColor=yu?0xbdb7a7:0xe7decc
    for(let i=0;i<6;i++){
      const x=s*(w*.17+i*w*.064)
      box(x,0,z+.38,.19,1,.19,stoneColor)
      stone(x,1.045,z+.38,.178,.171,.178,trim)
      if(i===5)continue
      for(const y of [.13,.76])box(x+s*w*.032,y,z+.38,w*.064,.126,.13,stoneColor)
      for(const v of sides)rod([x,.49+v*.25,z+.38],[x+s*w*.064,.49-v*.25,z+.38],.044,stoneColor)
    }
  }
}

// https://www.shaoxingtour.cn/rwjq/dyljq.htm
// Five-bay double-eaved offering hall, and three bays on each side.
export function dayu(m) {
  const { ground,box,hall,wall,grove,tree,rod,stone,local,roof } = m
  ground([[field]])
  box(0,.85,0,82,.047,59,tile)
  box(40,.85,0,40,.053,14,trim)
  for(let i=0;i<24;i++) box(3*i-21,.897,0,.056,.013,12,stoneGray)
  hall(-25,0,{w:28,d:15,h:6.21,angle:east,double:true,bays:5,color:vermilion,raised:1.6,wall:0x97372a,style:'dayu'})
  local(-25,2.45,0,east,()=>front(m,'yu',28,15,6.21))
  for(const s of sides) {
    hall(1,s*24,{w:18,d:8,h:4.66,angle:s>0?Math.PI:0,color:vermilion})
    wall(1,s*31,84)
    for (const x of [20,31,42,53]) {
      const z = s*11.36
      box(x,.85,z,2,.61,2,stoneGray,trim)
      rod([x,1.46,z],[x,8,z],.52,0x746858,.41,8)
      for(let j=0;j<7;j++) rod([x,1.72+j,z],[x,1.94+j,z],.57,0xb39056,.54,8)
      stone(x,8.19,z,.68,.7,.71,0x8b7150)
    }
    for(let i=0;i<9;i++) tree(-43+i*11,38*s,11,.85,'pine')
    grove(24,s*20,51,s*27,9,7)
  }
  wall(-40,0,62,Math.PI/2)
  grove(-55,-37,-46,37,34,14,.85,'pine')
  // Two perpendicular wings leave a central ritual path.
  for(const s of sides) local(24,.85,16*s,0,()=>{
    for (const t of sides) box(t*2,0,0,.51,3.56,.51,wood)
    roof(3.56,5.9,3.2,1.43)
    box(0,.94,0,2.81,1.54,.62,0x7e3023)
  })
  altar(m,-4,0)
}

// A waterside stage has an open front, side curtains, a screen and two
// opera figures. Orient the apron into the temple courtyard or over the canal.
function stage(m,x,z,angle=0) {
  const { layer,local,hall,box,rod,stone } = m
  layer('戏台',()=>local(x,0,z,angle,()=>{
    hall(0,0,{w:15,d:9,h:5.24,raised:1.45,open:true,double:true,color:vermilion,steps:false})
    box(0,2.3,-3.36,14.84,5.16,.39,0x812e21)
    box(0,2.92,-3.09,7.7,3.79,.25,0xeab56a)
    for(let i=0;i<4;i++) stone(i*1.54-2.4,4.1,-2.9,1.65,.73+i*.24,.14,0x587069)
    for (const s of sides) {
      for (let i=0;i<8;i++) {
        const X=s*(6.9-i*.51)
        const y=3.19+i*.52
        rod([X,y,2.64],[X,7.42,2.64],.49,i%2===0?0xdd3f24:0xc62c22,.35,7)
      }
      const x = s*1.21,c=s>0 ? 0x2c8686:0xef6853
      rod([x,2.3,2],[x,3.71,2],.38,c,.19,8)
      stone(x,3.88,2,.171,.22,.165,0xffdcac)
      stone(x,4.05,2,.24,.166,.23,0x312629)
      stone(x+.031,4.2,2,.116,.133,.13,c)
      rod([x,3.54,2],[x-.46*s,3.47,2.1],.117,c,.23)
      rod([x-.45*s,3.47,2.1],[x-.38*s,3.08,2.25],.14,trim,.17)
    }
  }))
}

export function caoe(m) {
  const { ground,box,hall,wall,grove,tree,path,ripples,tablet } = m
  ground([[[[-60,-45],[51,-45],[51,45],[-60,45]]]])
  box(-5,.85,0,82,.046,63,tile)
  box(44,.85,0,12,.056,90,0xb7b6a6)
  box(50.5,.85,0,.42,.43,90,trim)
  ripples(56,0,5,85,43)
  hall(-21,0,{w:26,d:14,h:5.87,bays:5,double:true,angle:east,color:wood,raised:1.32,wall:0xe6b452,style:'caoe'})
  m.local(-21,2.17,0,east,()=>front(m,'cao',26,14,5.87))
  hall(-39,0,{w:20,d:10,angle:east,wall:0xefc460})
  stage(m,14,0,-east)
  hall(29,0,{w:23,d:7,h:4.22,angle:east,open:true,bays:5,color:vermilion})
  wall(-49,0,65,Math.PI/2)
  for(const s of sides) {
    hall(-25,s*24,{w:24,d:9,angle:s>0?Math.PI:0,bays:5,wall:0xe9b951})
    hall(9,s*21,{w:36,d:4.2,angle:s>0?Math.PI:0,bays:9,open:true,h:3.61})
    wall(-9,s*32,81)
    wall(31,s*23,19,Math.PI/2)
    grove(-50,s*36,32,s*41,29,8)
    for(const x of [-8,2,12,22]) tree(x,s*13,6,.9,'pine')
    for(const x of [-5,0,5,10,15]) tablet(x,s*26,.89,2.76,1.21,7)
    path([[34,s*8],[42,s*8]],3.52)
  }
  // Open-sided roofed censer on a carved stone plinth.
  m.local(-7,.88,0,0,()=>{
    const bronze=0x50695f
    box(0,0,0,2.9,.31,2.9,stoneGray,trim)
    for(const s of sides)for(const k of sides)box(s*.91,.31,k*.91,.118,2.36,.118,bronze)
    box(0,.84,0,2,.57,2,bronze)
    box(0,1.39,0,2.21,.103,2.21,0xc89d58)
    m.roof(2.6,3,3,.91,1)
    m.stone(0,3.68,0,.19,.27,.19,0xbe9656)
  })
}

export function xishi(m) {
  const {ground,box,path,hall,pavilion,grove,ripples,stairs,boat,wall,tree,stone} = m
  const shore = [[-60,-45],[60,-45],[60,15],[43,15],[38,20],[1,20],[1,17],[-24,17],[-31,10],[-60,10]]
  ground([[shore]])
  box(-9,.85,-20,48,1.21,31,stoneGray,tile)
  hall(-9,-20,{y:2.06,w:24,d:11,h:5.25,raised:1.04,bays:5,color:0x5c392a,style:'xishi'})
  m.local(-9,3.10,-20,0,()=>front(m,'xi',24,11,5.25))
  for(const s of sides) {
    const x=-9+s*6.94
    box(x,2.06,-5.42,1.42,.49,1.42,stoneGray,trim)
    box(x,2.55,-5.42,1.61,.17,1.61,trim)
    stone(x,3.31,-5.52,.58,.81,.57,stoneGray)
    stone(x,4.01,-5.23,.52,.52,.54,trim)
    for(let j=0;j<12;j++){
      const a=j*Math.PI/6
      stone(x+.48*Math.cos(a),4.04+.48*Math.sin(a),-5.23,.138,.154,.17,stoneGray)
    }
    for(const t of sides){
      stone(x+t*.19,4.07,-4.77,.064,.06,.043,wood)
      stone(x+t*.29,2.92,-5.06,.204,.37,.218,stoneGray)
    }
    stone(x,3.84,-4.77,.22,.14,.137,stoneGray)
  }
  stairs(-9,.85,-4.5,12,1.21,8)
  for(const s of sides) hall(-9+s*20,-20,{y:2.06,w:23,d:4.3,open:true,angle:s*1.57,bays:5})
  path([[-51,4],[-11,4],[4,9],[27,10],[45,4],[58,4]],3.79)
  path([[-9,-3],[-9,16]],4.4)
  path([[10,10],[10,19]],4.55)
  stairs(10,0,20,5,.85,5)
  pavilion(29,12,{r:3.45,n:6})
  hall(31,-14,{w:16,d:9})
  wall(16,-19,32,Math.PI/2)
  grove(-54,-39,51,-38,30,11)
  grove(-54,-31,-41,-3,25,12)
  grove(45,-32,55,-5,17,10)
  grove(22,-1,36,4,6,6,.85,'plum')
  for(const x of [-48,-37,-21,-16,0,18,36,50]) tree(x,x< -30?7:13,7)
  for(let i=0;i<9;i++) stone(-30+i*1.48,.46,13+i*.63,1.64,1.27,1.6,0x817e69)
  ripples(0,33,113,21,130)
  boat(30,31,-.14)
  boat(-17,25,.18)
}

export function yueju(m) {
  const {ground,box,hall,path,grove,tree,bridge,ripples,boat,lantern} = m
  ground([[[[-60,-45],[60,-45],[60,-5],[-60,-5]]],[[[-60,9],[60,9],[60,45],[-60,45]]]],tile)
  stage(m,-4,-8)
  for(const x of [-11,-6,-2,3]) box(x,-.12,-3.62,.47,1.03,.47,stoneGray)
  hall(-4,-24,{w:25,d:11,wall:0xf0c08e,bays:5})
  for(const s of sides) {
    for(let i=0;i<2;i++) {
      const x=(23+i*19)*s-1
      hall(x,-17,{w:15,d:9,h:i===0?4:5})
      hall(x,28,{w:15,d:9,angle:Math.PI})
      for(let j=0;j<8;j++) lantern(x-7+j*2,3.02,-10)
      box(x,2.97,-10,14,.08,.09,wood)
      for(const t of [-1,1]) box(x+7*t,.85,-10,.11,2.13,.11,wood)
    }
    bridge(s*35,2,{angle:Math.PI/2,span:19,rise:3.16,w:3.13})
    grove(53*s,-35,54*s,-13,8,9)
    grove(54*s,15,55*s,36,8,8)
    tree(18*s,13,6)
  }
  for(const z of [-38,39]) grove(-47,z,47,z+1,22,9)
  for(let i=0;i<7;i++) for(let j=0;j<5;j++) {
    const x = -18+j*6,z=14+i*2.05
    box(x,.85,z,4.8,.58,.61,wood)
    box(x,1.41,z+.24,4.8,.55,.12,0xa04a27)
  }
  path([[-56,10],[56,10]],1.44,.87,stoneGray)
  boat(19,1,.08)
  boat(-27,3,-.17)
  ripples(0,2,114,12,84)
}
