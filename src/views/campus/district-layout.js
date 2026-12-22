import { point } from './nanshan/buildings.js'

// 两张地图共用的校外示意坐标。只给导览开放指定步行路段，不计入校园业务统计。
const xs = [-2570,-2190,-1850,-1510,-1160,-805,-590,-330,-105,150,415,705,963,1240,1510,1715,2040,2310,2700,3090,3440,3810]
const zs = [-2480,-2100,-1730,-1370,-1070,-705,-465,-266,-78,152,402,635,907,1160,1450,1710,1930,2280,2650,3020,3450]
export const blend = (a,b,t) => [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
export const distance = (a,b) => Math.hypot(b[0]-a[0],b[1]-a[1])

export function randomStream(seed){
  return () => (seed=seed*16807%2147483647)/2147483647
}

// 建筑、绿带和街道共用街角。远离校园后适当增加道路转角和街坊尺度。
function junction(x,z){
  const r=Math.min(1,Math.hypot(x-570,z-420)/1800)
  return [
    x+r*(121*Math.sin(z/570)+42*Math.sin((x+z)/255)),
    z+r*(112*Math.sin(x/505)+58*Math.cos((z-x)/311))
  ]
}

const corners=zs.map(z=>xs.map(x=>junction(x,z)))
export const corner=(x,z)=>corners[zs.indexOf(z)][xs.indexOf(x)]
// 城南大道斜穿校园东北角，东接环路。文澜书院与主校区之间保留一条东西向道路。
export const gateRoad=[
  point(188,-66),point(204,-82),point(323,37),point(378,88),blend(corner(1240,152),corner(1240,402),.38)
]
export const streetside=[
  gateRoad,
  [gateRoad[1],point(59,-227),blend(corner(415,-78),corner(705,-78),.881)],
  [point(45,-213),point(59,-227)],
  [point(-484,-120),point(-509,-120),point(-500,2),point(-518,78),point(-582,181),
   point(-641,296),point(-683,365),point(-771,488),[63,589],corner(-105,635)],
  [point(-509,-120),point(-510,-295)],
  [point(378,88),point(357,251),point(282,467),point(201,702),point(91,923),corner(705,907)],
  [point(-683,365),point(-657,400),point(-558,454),point(-394,541),point(-47,663),point(201,702)],
  [point(258,-3),point(295,9)],
  // 以下支路是校外配景。共有的路口同时供手绘、模型和行道树退界使用。
  [point(-509,-120),[112,83],blend(corner(-105,-78),corner(-105,152),.55)],
  [blend(corner(-105,-78),corner(150,-78),.86),[112,83],[102,253],[64,369],corner(-105,402)],
  [point(-518,78),[102,253],blend(corner(-105,152),corner(-105,402),.35)],
  [[63,589],[178,635],[304,700],[409,745],blend(corner(150,907),corner(415,907),.93)],
  [gateRoad[1],[890,72],[924,38],blend(corner(705,-78),corner(963,-78),.89)],
  [[890,72],[957,139],[1062,188],blend(corner(1240,152),corner(1240,402),.116)],
  [point(357,251),[1102,389],corner(1240,402)],
  [point(282,467),[1017,586],[1104,637],corner(1240,635)],
  [point(201,702),[1035,748],blend(corner(1240,635),corner(1240,907),.354)],
  [blend(gateRoad[3],gateRoad[4],.5),[1102,389],[1093,494],[1104,637],[1035,748]]
]
export const housingRows=[
  [1097,13,.015,2,61,3],[1104,81,.04,2,63,4],[1113,148,-.03,2,65,3],
  [150,851,.067,4,61,2],[910,871,.04,4,67,2],
  [1192,468,-.21,1,62,2],[1198,541,-.17,1,62,2],[1192,609,-.16,1,66,2]
]

const riverRow=zs.indexOf(1160)
export const inBelt=(x,z)=>Math.hypot(x-570,z-420)<3050
export function bank(i,t,side){
  const edge=j=>blend(corners[j][i],corners[j][i+1],t)
  const a=edge(riverRow),b=edge(riverRow+1),x=a[0]
  const center=.48+.112*Math.sin(x/246)+.043*Math.cos(x/115)
  return blend(a,b,center+side*(.20+.055*Math.sin(x/353)))
}

// 步道跟随北岸折线接到桥面。与河道绘制使用相同的分段数。
export function waterfront(){
  const i=xs.indexOf(1240)
  const shore=Array.from({length:13},(_,k)=>bank(i-1,1-k/12,-1.24))
  return {shore,bridge:bank(i,0,0)}
}

// 街坊共用相同的道路拓扑、退界距离、建筑基底和高度。各引擎独立选择细节层次。
function parcel(corners,x,z,seed){
  const random=randomStream(seed)
  const plots=[]
  const [a,b,c,d]=corners
  const w=(distance(a,b)+distance(c,d))*.5,h=(distance(a,d)+distance(b,c))*.5
  const point=(u,v)=>blend(blend(a,b,u),blend(d,c,u),v)
  const patch=(u,v,s,t)=>[point(u,v),point(s,v),point(s,t),point(u,t)]
  const radius=Math.hypot(x-570,z-420), near=radius<1560
  const padX=23/w,padZ=23/h
  const park=random()<(near?.21:.185)||radius>2790
  const oldTown=!park&&(random()<.29||z===907||z===1450)
  const towers=!park&&!oldTown&&random()<.33

  const lawn=patch(padX,padZ,1-padX,1-padZ)
  const lot={corners,point,lawn,park,towers,oldTown,near,radius,w,h,padX,padZ,plots}
  if(park){
    const u=.35+random()*.3,v=.33+random()*.34
    lot.center=point(u,v)
    lot.pond=random()<.48
    lot.walk=lot.pond
      ? [point(0,.27),point(u-.23,v-.05),point(u-.16,v+.17),point(u+.03,v+.22),point(u+.21,v+.12),point(1,.65)]
      : [point(0,.23),point(.25,.32),lot.center,point(.68,.72),point(1,.78)]
    return lot
  }
  const cols=Math.max(1,Math.floor((w-48)/(oldTown?68:96)))
  const rows=Math.max(1,Math.floor((h-48)/(oldTown?49:towers?97:64)))
  const floors=oldTown?2:towers?(near?6:9)+Math.floor(random()*4):3+Math.floor(random()*4)
  const du=(1-2*padX)/cols,dv=(1-2*padZ)/rows
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const u=padX+du*i,v=padZ+dv*j
    const tall=towers&&(i+j)%2===0
    if(cols*rows>=6 && random()<.13)continue
    const ix=tall?.28:.1+random()*.09,iz=oldTown?.16:.23
    const plot=patch(u+du*ix,v+dv*iz,u+du*(1-ix),v+dv*(1-iz))
    const count=(!tall&&towers?4:floors)+Math.floor(random()*(tall&&!near?6:2))

    plots.push({site:plot,floors:count,tree:point(u+.03*du,v+.36*dv)})
  }
  return lot
}
// 只在校门一侧补接驳路，避免把示意街道铺进校区。
export function approach(campus){
  if(campus.key==='nanshan')return streetside
  const [x,z]=campus.nodes.gate
  const end=campus.key==='hexi'?corner(-105,402):campus.key==='hedong'?corner(1240,402):
    corner(x<350?150:x<820?705:963,907)
  return [[[x,z],end]]
}

// 只续绘风则江在原图边界以外的两段，保留校内岸线与导览点。
export function riverBanks(campus){
  const [p,...rest]=campus.water
  if(campus.key==='hexi')return [[
    [620,-2600],[565,-1550],[705,-945],[687,-526], ...p.slice(0,5),
    [1404,932],[1462,1140],[1476,1320],[1620,1320],[1615,1110],[1564,950],
    ...p.slice(5),[856,-535],[880,-934],[740,-1530],[782,-2600]
  ],...rest]
  if(campus.key==='hedong')return [[
    [-790,-2560],[-514,-1380],[-524,-926],[-348,-403], ...p.slice(0,5),
    [575,1089],[524,1316],[372,1316],[386,1122], ...p.slice(5),
    [-535,-348],[-694,-891],[-702,-1370],[-941,-2560]
  ],...rest]
  return campus.water
}

function crosses(a,b,poly){
  const cross=([x,z],[u,v],[p,q])=>(u-x)*(q-z)-(v-z)*(p-x)
  return poly.some((c,j)=>{
    const d=poly[(j+1)%poly.length]
    return cross(a,b,c)*cross(a,b,d)<0 && cross(c,d,a)*cross(c,d,b)<0
  })
}

export function contains(outline,[x,z]){
  let within=false
  for(let i=0,j=outline.length-1;i<outline.length;j=i++){
    const [a,b]=outline[i],[c,d]=outline[j]
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)within=!within
  }
  return within
}

function overlapsWater(site,poly){
  if(contains(poly,site[0])||contains(site,poly[0]))return true
  return site.some((a,i)=>crosses(a,site[(i+1)%4],poly))
}

export function townPlan(campus){
  const roads=[],lots=[],river=[]
  // 分开地块布局与楼内细节的随机序列，防止连续地块的类型跟随行列变化。
  const seeds=randomStream(1000+campus.name.charCodeAt(0)*37)
  const water=riverBanks(campus)
  const stream=water!==campus.water?water[0]:null
  const avenue=(a,b,main,bridge=false)=>{
    const crossing=!!stream&&crosses(a,b,stream)
    roads.push({a,b,main,crossing,bridge:bridge||crossing})
  }
  for(let j=0;j<zs.length;j++)for(let i=0;i<xs.length;i++){
    const x=xs[i],z=zs[j],a=corners[j][i]
    const withinX=x>=-105&&x<1240, withinZ=z>=-78&&z<907
    const horizontal=i<xs.length-1&&!(withinX&&z>-78&&z<907)
    const vertical=j<zs.length-1&&!(withinZ&&x>-105&&x<1240)
    if(horizontal)avenue(a,corners[j][i+1],j%3===0||z===-78||z===907)
    if(vertical){
      const main=i%3===1||x===-105||x===1240
      if(j!==riverRow||main)avenue(a,corners[j+1][i],main,j===riverRow)
    }
    if(j===riverRow&&horizontal)river.push(i)
    else if(i<xs.length-1&&j<zs.length-1&&!(withinX&&withinZ)){
      const b=corners[j][i+1],c=corners[j+1][i+1],d=corners[j+1][i]
      const center=blend(a,c,.5)
      if(inBelt(...center)){
        const lot=parcel([a,b,c,d],center[0],z,1+Math.floor(seeds()*2147483645))
        if(stream && overlapsWater(lot.corners,stream)){
          lot.plots=lot.plots.filter(p=>!overlapsWater(p.site,stream))
          lot.pond=false
        }
        lots.push(lot)
      }
    }
  }

  return {roads,lots,river}
}
