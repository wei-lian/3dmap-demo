import { inside, touches } from './street-plan.js'
import { noise } from './landscape.js'

const { abs, cos, sin, hypot, atan2, PI }=Math
const tile=[0x3c4648,0x4c5559,0x555e60,0x494945]
const plaster=[0xf5f1e4,0xf2ead5,0xeae8e1,0xf2f1ec]
const timber=[0x764631,0x695142,0x4f4943,0x874d32]

// 道路、河道和建筑之间取整块净空，不允许只看几个角点就跨过狭窄水道。
function freeLot(plan,mid,r,line){
  if(plan.streets.some(p=>p!==line&&p.distance(...mid)<p.half+r+1.2))return false
  if(plan.sites.some(o=>touches(o.parcel||o.ring,...mid,r+1.1)))return false
  if(plan.water.some(([outer])=>touches(outer,...mid,r+.7)))return false
  return !plan.streams.some(p=>p.distance(...mid)<r+p.half+.7)
}

// 密集路网内的背街小区按街道走向分组留出巷道，已有建筑和非建设用地优先。
function backstreets(plan,lanes,coverAt){
  if(!coverAt)return
  const {sites,x,z,plots}=plan
  let added=0
  for(const line of lanes){
    const c=line.u,s=line.v
    for(const side of [-1,1])for(let t=10;t<line.length;t+=31){
      if(added>=67)return
      const seed=Math.floor(noise(Math.floor(x+line.ax)+t,Math.floor(z+line.az)*side)*65535)
      const [a,b]=line.point(t,side*(line.half+46+noise(seed,45)*8))
      if(Math.max(abs(a),abs(b))>294||coverAt(a+x,b+z)!==4)continue
      if(plots.some(([kind,ring])=>kind==='industrial'&&inside(ring,a,b)))continue
      const u=8.4+noise(seed,51)*3.7,v=4.75+noise(seed,32)*2.3
      if(!freeLot(plan,[a,b],hypot(u,v)+1))continue
      const ring=[[-u,-v],[u,-v],[u,v],[-u,v]].map(([i,j])=>[a+i*c-j*s,b+i*s+j*c])
      const h=3.1*(3+Math.floor(noise(seed,54)*4))
      sites.push({ring,h,kind:0,cx:a,cz:b,index:seed,distance:hypot(a,b)})
      added++
    }
  }
}

// 优先保留原有轮廓和用地。只在完整院落能落在陆地、路外时补建，沿路成组留出巷口。
export function infill(plan,coverAt) {
  const {x,z,streets,sites,plots}=plan
  const rural=sites.length<20
  const lanes=streets.filter(s=>s.rank>=2&&s.rank<=5&&s.length>19)
    .sort((a,b)=>Number(!!b.active)-Number(!!a.active)||a.distance(0,0)-b.distance(0,0))
  const added=[]
  rows:for(const line of lanes){
    const u=Math.round(line.ax+x),v=Math.round(line.az+z)
    for(const side of [-1,1]){
      const yaw=atan2(-line.v,line.u)+(side>0?PI:0)
      const c=cos(yaw),s=sin(yaw)
      const phase=noise(u*side,v)*12
      for(let t=8+phase;t<line.length-5;t+=17.8){
        if(added.length>=58)break rows
        const seed=Math.floor(noise(u+Math.round(t)*side,v)*65535)
        const rand=n=>noise(seed,n)
        const near=line.active&&line.distance(0,0)<85
        const w=9+rand(1)*4.7,d=7.2+rand(2)*3.7
        const court=rand(3)>.46?6.6:3.6
        const dist=line.half+(line.rank<=4?4.1:3.35)+court+d/2+rand(4)*2.7
        const [a,b]=line.point(t,dist*side)
        if(Math.max(abs(a),abs(b))>302)continue
        const kind=coverAt?.(x+a,z+b)
        if(kind===1||kind===2||kind===3)continue
        const use=plots.find(([,r])=>inside(r,a,b))?.[0]
        if(use&&use!=='residential'&&use!=='commercial'&&use!=='retail')continue
        const group=noise(u+Math.floor(t/72),v+side)
        if(!use&&!near&&kind!==4&&group<(rural?.52:.68))continue
        if(!use&&near&&group<.23&&hypot(a,b)>56)continue
        if(rand(5)<(use?.08:.15))continue
        const world=(i,j)=>[a+i*c+j*s,b-i*s+j*c]
        const footprint=(width,front)=>[[-width,-d/2],[width,-d/2],[width,front],[-width,front]].map(([i,j])=>world(i,j))
        const ring=footprint(w/2,d/2)
        const parcel=footprint(w/2+.65,d/2+court)
        const r=hypot(w/2+.65,(d+court)/2)
        const mid=world(0,court/2)
        if(!freeLot(plan,mid,r,line))continue
        const levels=rand(6)>.72?3:rand(6)<.12?1:2
        const lot={ring,parcel,kind:3,house:true,cx:a,cz:b,w,d,court,yaw,levels,index:seed,
          h:levels*3.13,distance:hypot(a,b),drive:dist-line.half-(line.rank<=4?3.45:2.28)}
        sites.push(lot)
        added.push(lot)
      }
    }
  }
  backstreets(plan,lanes,coverAt)
  return added
}

// 车身采用沿纵向的轮廓，车轮和玻璃按真实朝向分别着色。
function parkedCar(w,paint) {
  const {box,profile}=w
  box(0,.2,0,4.14,.53,1.72,paint)
  profile([[-2.08,.72],[2.08,.72],[1.81,.93],[-1.94,.98]],0,1.68,paint)
  profile([[-1.73,.97],[1.26,.92],[.5,1.51],[-1.12,1.51]],0,1.54,0x354c57,1.45)
  box(-.31,1.49,0,1.67,.074,1.46,paint)
  for(const k of [-1,1]){
    box(-.27,.93,k*.765,.098,.59,.045,0x28343b)
    box(.96,.93,k*.874,.26,.126,.21,paint)
    box(2.077,.596,k*.56,.039,.147,.48,0xfff6e1)
    box(-2.078,.55,k*.6,.05,.17,.42,0xc04334)
    for(const i of [-1.35,1.35])for(const r of [.324,.179]){
      const ring=Array.from({length:10},(_,j)=>[i+r*cos(j*PI/5),.325+r*sin(j*PI/5)])
      profile(ring,k*.811,r>.2?.185:.198,r>.2?0x24282c:0xb6c3c7)
    }
  }
  box(2.084,.27,0,.04,.23,.88,0x283039)
  box(-2.078,.39,0,.04,.134,.45,0x35709e)
}

// 小店和院门旁停放电动车。车把、脚踏、后座与车篮留出各自的轮廓。
function scooter({box,profile,beam},index) {
  const paint=[0x3f7777,0xdee1d8,0x9f3a33,0x4c607c,0xebba56][index%5]
  for(const x of [-.57,.59]){
    for(const r of [.246,.17,.068]){
      const ring=Array.from({length:12},(_,i)=>[x+r*cos(i*PI/6),.246+r*sin(i*PI/6)])
      profile(ring,0,r>.2?.117:r>.1?.122:.133,r>.2?0x252b2c:r>.1?0x889398:0x485261)
    }
    beam([x,.24,0],[x-.104,.59,0],.15,.057,0x344244)
  }
  profile([[-.72,.46],[-.04,.36],[.028,.64],[-.68,.69]],0,.395,paint)
  box(-.37,.68,0,.74,.11,.416,0x383333)
  box(-.736,.564,0,.055,.087,.27,0xb52b1f)
  box(.183,.216,0,.62,.088,.38,0x363d44)
  beam([.431,.279,0],[.306,.84,0],.382,.15,paint)
  beam([.306,.82,0],[.27,1.038,0],.062,.063,0x4b5656)
  box(.266,1.012,0,.065,.06,.708,0x303a3d)
  box(.332,.92,0,.19,.151,.32,paint)
  box(.432,.94,0,.025,.11,.241,0xfff1cb)
  box(.633,.596,0,.344,.21,.409,0x3b4342)
  box(.633,.79,0,.371,.031,.427,0x657474)
  for(const k of [-1,1]){
    beam([.27,1.04,k*.182],[.355,1.182,k*.286],.024,.021,0x343941)
    box(.354,1.17,k*.29,.044,.079,.137,0x455057)
    beam([-.18,.245,0],[-.248,0,k*.148],.034,.036,0x262a2f)
  }
}

function planter({turn,face},x,z,seed,close) {
  const size=.72+noise(seed,5)*.37,h=.43*size
  const clay=[0x92553a,0xac724e,0x796856][seed%3]
  turn(x,.038,z,[[0,.19*size],[h,.29*size],[h+.05,.303*size]],9,clay)
  turn(x,h+.083,z,[[0,.261*size],[.018,.265*size]],8,0x4f472d)
  if(!close){
    turn(x,h+.101,z,[[0,.21],[.29,.34],[.51,.105]],7,seed%2?0x698e3c:0x487a50)
    return
  }
  const y=h+.104
  for(let i=0;i<27;i++){
    const a=i*2.4+seed,c=cos(a),s=sin(a)
    const run=(.165+noise(seed,i)*.35)*size
    const rise=(.96-run)*size*(.65+.42*noise(i,seed))
    const blade=(r,h,k=0)=>[x+c*r-k*s,y+h,z+s*r+k*c]
    const stem=blade(run*.18,0),tip=blade(run,rise*.74)
    const l=blade(run*.59,rise*.66,-.084),r=blade(run*.59,rise*.66,.084)
    const ink=[0x577c33,0x467649,0x829a40,0x629344][i%4]
    face([stem,r,tip,l],ink)
    face([stem,l,tip,r],ink)
    if(i%6===1&&seed%3!==1)turn(tip[0],tip[1],tip[2],[[0,.035],[.065,.077],[.095,.056]],5,
      seed%3?0xd84f4a:0xf7b84f)
  }
}

// 沿街开间采用不同的阳台、花槽和雨棚。通用店招是立面装饰，不加入地图地点索引。
function frontage(w,a,b,levels,index,trim,shop){
  const {box,turn,inscribe,beam}=w
  if(levels>1&&index%3!==0){
    const length=index%2?a*1.53:4.16
    box(0,3.17,b+.5,length,.18,1.09,0xc8c6b9)
    box(0,4.14,b+.99,length,.072,.08,trim)
    box(0,3.28,b+.97,length,.19,.11,0xaaa79c)
    const steps=Math.ceil(length/.39)
    for(let j=0;j<=steps;j++)box(length*(j/steps-.5),3.32,b+1,.046,.84,.051,trim)
    for(const s of [-1,1])box(length*.5*s,3.32,b+.5,.087,.83,.99,0xded7c7)
    if(index%2){
      box(0,3.94,b+1.13,2.32,.24,.26,0xa68060)
      for(let i=-3;i<=3;i++)turn(i*.31,4.1,b+1.13,[[0,.15],[.2,.212],[.34,.08]],5,i%3?0x5a853f:0xb85053)
    }
  }
  if(shop){
    const shade=[0x245c56,0x9b3c29,0x244961][index%3]
    box(0,2.45,b+.13,5.04,.69,.23,shade)
    inscribe(['茶舍','面馆','早点','小吃'][index%4],0,2.8,b+.26,2.26,.54)
    for(let i=-6;i<=6;i++){
      const x=i*.374,ink=i%2===0?shade:0xeee2c2
      beam([x,2.42,b+.025],[x,2.19,b+1.36],.377,.076,ink)
      box(x,2.05,b+1.36,.374,.15,.057,ink)
    }
    for(const s of [-1,1]){
      const x=s*2.89
      box(x,2.97,b+.41,.06,.062,.83,trim)
      w.lit(.9,()=>turn(x,2.11,b+.67,[[0,.16],[.12,.27],[.45,.28],[.59,.134]],10,0xd74424))
      turn(x,1.89,b+.67,[[0,.046],[.22,.066],[.26,.146]],7,0xe3a43f)
      box(x,2.69,b+.67,.027,.3,.027,0x392d25)
    }
  }
}

// 屋顶采光窗、山墙通风口、雨水管和外机给不同朝向提供尺度参照。
function utilities(w,a,b,h,ridge,index){
  const {box,beam,place,face}=w
  if(index%4!==1){
    const x=index%2?-a*.52:a*.52,k=index%3?-1:1
    const r=ridge+.15
    for(let i=0;i<3;i++){
      const m=x+(i-1)*.73
      const y=v=>h+r*(1-v)+.115,z=v=>k*(b+.47)*v
      beam([m,y(.2),z(.2)],[m,y(.52),z(.52)],.716,.083,0xa1acac)
      beam([m,y(.21)+.045,z(.21)],[m,y(.51)+.045,z(.51)],.638,.035,0x385466)
    }
  }
  for(const s of [-1,1])place(s*a,0,0,s*PI/2,()=>{
    const panel=(x,y,w,h,d,color)=>face([[x,y,d],[x+w,y,d],[x+w,y+h,d],[x,y+h,d]],color)
    box(0,h+.08,.048,b*.86,.093,.128,0x626a68)
    panel(-.44,h+.31,.88,.56,.026,0x3c4845)
    for(let k=-2;k<=2;k++)panel(.16*k-.024,h+.31,.048,.56,.04,0xb1afa2)
    if((index+s)%3===0)return
    const y=h>5?4.04:1.36
    box(0,y,.18,1.04,.61,.376,0xe2e1cd)
    for(let j=0;j<6;j++)panel(-.42,y+.102+j*.076,.68,.033,.38,0x687572)
    panel(.32,y+.28,.11,.1,.38,0x447d84)
    for(const k of [-1,1])box(k*.41,y-.054,.23,.073,.063,.47,0x5f6760)
    box(.63,.07,.065,.067,y+.45,.093,0x88867c)
  })
}

// 立面朝向道路。近处增加屋脊、檐口、窗棂、雨棚和院墙，远处省去细部。
export function drawHomes(w,lots) {
  if(!lots.length)return
  const {box,beam,face,profile,part,place,turn}=w
  function house({w:width,d,h,court,levels,index,distance,drive}){
    const a=width/2,b=d/2,detail=distance<173
    const trim=timber[(index>>3)%4],roof=tile[index%4],wall=plaster[(index>>5)%4]
    const ridge=1.43+d*.063,front=b+.024
    box(0,.001,0,width,h,d,wall)
    box(0,.005,0,width+.08,.42,d+.08,0x999993)
    box(0,.017,(drive+b)/2,width+.42,.021,drive-b+.4,0xcdc4af)
    place(0,h,0,PI/2,()=>{
      profile([[-b,0],[b,0],[0,ridge]],0,width,wall)
    })
    for(const k of [-1,1]){
      beam([0,h-.047,k*(b+.47)],[0,h+ridge+.105,0],width+.67,.19,roof)
      box(0,h-.14,k*(b+.47),width+.72,.2,.18,0x323b40)
      if(detail){
        beam([k*(a+.28),h+.04,-b-.47],[k*(a+.28),h+ridge+.23,0],.17,.13,0x81837e)
        beam([k*(a+.28),h+ridge+.23,0],[k*(a+.28),h+.04,b+.47],.17,.13,0x81837e)
        box(k*(a-.16),0,b+.095,.096,h,.12,0x838d8b)
      }
    }
    box(0,h+ridge+.13,0,width+.94,.24,.27,0x394348)
    // 采用薄面表现窗格，避免每扇窗都生成实体网格。
    const pane=(x,y,z,ww,hh,color)=>face([[x-ww/2,y,z],[x+ww/2,y,z],[x+ww/2,y+hh,z],[x-ww/2,y+hh,z]],color)
    for(const k of [-1,1])place(0,0,0,k===1?0:PI,()=>{
      for(let i=0;i<levels;i++)for(const j of [-1,0,1]){
        const door=i===0&&j===0&&k===1
        const x=j*width*.31,y=i*3.13+(door?.078:.861),ww=door?1.96:1.75,hh=door?2.45:1.54
        pane(x,y,front,ww,hh,trim)
        const light=noise(index+i,j+6*k)
        w.lit(!door&&light>.38?light:0,()=>pane(x,y+.096,front+.015,ww-.2,hh-.2,door?0x55382b:0x3d555d))
        if(detail){
          pane(x,y,front+.03,.079,hh,trim)
          pane(x,y+hh*.72,front+.031,ww,.075,trim)
          if(!door)pane(x,y-.09,front+.039,ww+.22,.11,0xaaa99d)
        }
      }
    })
    if(!detail)return
    for(const k of [-1,1])place(k*a,0,0,k*PI/2,()=>{
      for(let i=0;i<levels;i++)for(const j of [-1,1]){
        const light=noise(index-i,j+14*k)
        w.lit(light>.42?light:0,()=>pane(j*d*.23,i*3.13+1.03,.026,1.17,1.24,0x50616a))
        pane(j*d*.23,i*3.13+1.03,.04,.063,1.24,0xe7e6db)
      }
    })
    const shop=distance<91&&(index%5===0||index%7===2)
    if(distance<119){
      frontage(w,a,b,levels,index,trim,shop)
      utilities(w,a,b,h,ridge,index)
    }
    const awning=[0x86402f,0x3b7372,0x485861,0x977956][index%4]
    box(0,.038,b+.41,2.58,.122,.87,0xb2ae9f)
    if(!shop)box(0,2.81,b+.55,3.55,.14,1.27,awning)
    for(const k of [-1,1]){
      if(!shop)beam([k*1.54,2.33,b],[k*1.54,2.81,b+.88],.08,.115,trim)
      box(k*a,.01,b+court/2,.2,.87,court,wall)
      box(k*a,.86,b+court/2,.29,.1,court+.12,roof)
      box(k*a,.02,b+court,.38,1.31,.38,wall)
      box(k*a,1.32,b+court,.48,.095,.48,roof)
    }
    if(court>5){
      const color=[0xf3efde,0x708a9d,0x44505d,0xeeeae1,0xb35144,0x427773][index%6]
      place((index%2?1:-1)*(a-1.9),.039,b+3.26,PI/2+(index%5-2)*.042,()=>parkedCar(w,color))
    }
    const side=index%2?-1:1
    for(let j=0;j<1+index%3;j++){
      planter(w,side*(a-.85-j*.76),b+court-.69-.23*noise(index,j),index+j,distance<77)
    }
    if(distance<95&&(shop||index%3===1)){
      const pos=court>5?side*(a-2.65):-side*(a-1.78)
      place(pos,.039,b+court-(court>5?2:1.35),index%2?-.36:PI+.29,()=>scooter(w,index))
    }
    if(court>5&&distance<110){
      const x=side*(a-1.18)
      turn(x,.04,b+3.16,[[0,.126],[2.62,.092]],7,0x6b5147)
      for(let j=0;j<3;j++)turn(x+.48*cos(j*2.1),1.99+j*.35,b+3.16+.47*sin(j*2.1),
        [[0,.38],[.57,1.03],[1.21,.78],[1.56,.31]],7,j===0?0x44754c:0x759646)
    }
  }
  part('沿街民居与院落',()=>{
    for(const lot of lots)place(lot.cx,.94,lot.cz,lot.yaw,()=>house(lot))
  })
}
