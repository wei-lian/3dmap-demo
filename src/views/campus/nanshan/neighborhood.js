import { blend, distance, randomStream, streetside } from '../district-layout.js'
import { offset, point } from './buildings.js'
import { streamMouth } from './grounds.js'

// 校外示意用全图坐标。建筑、地面和车位由同一组点投影，均不进入学校名录或步行图。
const plot=(x,z,w,d,a=0)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>offset(x,z,a,i*w/2,j*d/2))
const palette={
  courtyard:['#7f9584','#d5d7ac'],garden:['#678c70','#adcf8d'],field:['#719366','#c0d68c'],
  path:['#a3ac9d','#f7e4bf'],pavement:['#818e8e','#d4c7ab'],paint:['#e4ded0','#fff7e3'],
  shore:['#93a76d','#d4db93'],stream:['#498e92','#6cb7c1']
}

// 正门前与校外主路分开处理，黄线沿城南大道延伸，入口和支路留出过街空间。
export function streetWidth(route,i) {
  if(route===streetside[0])return i===1?21:24
  if(route===streetside[1])return 24
  return 14
}

export function segmentDistance([x,z],a,b){
  const dx=b[0]-a[0],dz=b[1]-a[1]
  const t=Math.min(1,Math.max(0,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)))
  return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t)
}

export function neighborhood() {
  const random=randomStream(128360)
  const rows=[],surfaces=[],cars=[],trees=[],lots=[]
  const ground=(site,kind,y)=>{
    const [color,ink]=palette[kind]
    surfaces.push({site,kind,color,ink,y})
  }
  function path(line,w=3.4,kind='path',y=-1.14) {
    for(let j=1;j<line.length;j++){
      const a=line[j-1],b=line[j],l=distance(a,b)
      ground(plot(...blend(a,b,.5),l+w*.44,w,Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI),kind,y)
    }
  }
  function row(x,z,angle,n,w,d,floors,facing=1) {
    const spacing=w+7.6
    const width=spacing*n+5
    const xy=(u,v)=>offset(x,z,angle,u,v)
    ground(plot(x,z,width,d+16,angle),'courtyard',-1.38)
    path([xy(-width/2,facing*(d/2+5)),xy(width/2,facing*(d/2+5))],3)
    for(let j=0;j<n;j++){
      const [a,b]=xy(spacing*(j+.5-n/2),0)
      const depth=d-random()*2.2
      const count=Array.isArray(floors)?floors[j%floors.length]:floors
      const site=plot(a,b,w-.6-random()*1.9,depth,angle)
      rows.push({site,floors:count,facing})
      const [u,v]=xy(spacing*(j+1-n/2)-2.3,0)
      trees.push([u,v,11+random()*5])
    }
  }
  // 北面留出沿路退界，低层街坊的长轴随城南大道及门前斜街转向。
  row(414,8,-2,5,35,15,[3,3,4,2,3],-1)
  row(566,-5,-5,2,37,16,4,-1)
  row(813,28,45,3,32,16,[3,2,3])
  row(977,58,44,2,35,17,[4,5,4])
  row(994,-3,1,2,38,17,6,-1)
  row(979,189,23,2,29,15,3)
  // 西侧住宅与低层院落分成数个小街坊，中间保留树荫小径。
  row(196,2,1,3,36,19,[6,5,6],-1)
  row(197,46,1,3,36,19,[5,6,5])
  row(186,144,-2,3,35,17,[2,3,3],-1)
  row(206,207,-3,3,33,18,4)
  row(17,116,5,3,39,16,[2,3,2],-1)
  row(12,205,5,3,37,18,4)
  row(153,301,-4,2,38,17,5,-1)
  row(130,350,-49,2,31,19,3)
  row(8,330,-7,2,36,16,3)
  // 东部沿支路组织多层住宅，坡塘路外侧留出两处连续绿地。
  row(1045,292,4,2,35,17,[5,6],-1)
  row(1045,352,4,2,35,16,[4,5])
  row(1175,293,3,2,39,17,[3,2],-1)
  row(1175,357,3,2,39,17,[3,3])
  row(1042,441,6,2,33,16,5,-1)
  row(995,531,20,3,33,18,[5,5,6])
  row(1175,694,2,3,38,17,[4,3,4,3],-1)
  row(974,675,6,3,37,19,[3,2,3])
  row(899,800,4,2,35,17,4,-1)
  row(1063,807,4,4,40,17,[2,3,2,3],-1)
  // 文澜书院以南及西南山脚为稀疏街坊和田畦。
  row(589,870,1,4,40,16,[2,2,3,2])
  row(288,793,5,4,36,18,[5,5,4,5])
  row(157,712,22,3,37,16,3,-1)
  row(75,764,6,3,33,16,2)
  row(23,541,1,2,27,15,3)

  // 停车区每排共用一个车道，白线、车轮挡和车辆都按停车位旋转。
  function parking(x,z,angle,n) {
    const pitch=2.47,w=n*pitch
    const xy=(u,v)=>offset(x,z,angle,u,v)
    lots.push({x,z,angle,w:w+3,d:15})
    ground(plot(x,z,w+3,15,angle),'pavement',-.92)
    for(let j=0;j<=n;j++){
      const u=pitch*(j-n/2)
      for(const side of [-1,1]){
        ground(plot(...xy(u,side*4.84),.125,4.64,angle),'paint',-.845)
        if(j===n||random()>.56)continue
        const [a,b]=xy(u+pitch/2,side*5.1)
        const paint=['#e1e4d9','#587681','#aec4ca','#a65b47','#445661'][Math.floor(5*random())]
        cars.push({x:a,z:b,angle:angle+(side>0?0:180),paint,site:plot(a,b,1.62,3.64,angle)})
      }
    }
  }
  parking(431,38,-2,12)
  parking(198,109,0,15)
  parking(1047,323,4,13)
  parking(924,75,45,11)
  parking(580,843,1,12)
  for(const line of [
    [[282,37],[375,40],[528,34],[636,10],[699,-17]],
    [[846,-37],[859,12],[873,52],[892,72]],
    [[1084,252],[1093,282],[1092,325],[1091,385]],
    [[1124,252],[1126,325],[1178,326],[1248,332]],
    [[1104,385],[1161,440],[1155,518],[1132,632]],
    [[112,80],[169,109],[218,109],[272,110],[273,197],[280,218]],
    [[-6,80],[-6,149],[-10,173],[-10,248]],
    [[105,257],[197,273],[231,306]],
    [[487,816],[492,843],[626,843],[708,841],[795,840]],
    [[66,594],[31,667],[108,717],[204,752],[259,770],[404,779]]
  ])path(line)

  // 一条短水湾衔接溪流末端。用共享折点连接两岸，避免背景河道断在田块中。
  const banks=[
    streamMouth.map(p=>point(...p)),[[473,749],[468,740]],[[458,766],[450,756]],
    [[457,803],[443,800]],[[466,827],[447,831]],[[473,834],[452,847]],
    [[470,851],[459,856]],[[465,857],[463,859]]
  ]
  for(let i=1;i<banks.length;i++){
    const [a,b]=banks[i-1],[c,d]=banks[i]
    ground([a,b,d,c],'stream',-.82)
    if(i===1)surfaces.at(-1).top=1.46
    path([i===1?blend(a,c,.33):a,c],4.1,'shore',-1.07)
    path([i===1?blend(b,d,.33):b,d],4.1,'shore',-1.07)
  }
  // 西南侧留出连续的山脚绿带。林地中使用弯折小径和几块顺坡田畦。
  const greens=[
    [[-28,425],[98,388],[133,455],[56,528],[-13,518]],
    [[102,557],[161,508],[366,614],[323,682]],
    [[340,689],[382,624],[514,674],[458,714]],
    [[945,625],[992,593],[1071,643],[1028,718]],
    [[1178,794],[1263,784],[1271,900],[1189,908]],
    [[-33,-5],[70,1],[89,49],[-26,46]]
  ]
  for(const block of greens)ground(block,'garden',-1.49)
  for(const [x,z,a,n,len] of [[237,597,27,4,119],[411,675,18,3,83],[31,469,-16,4,62],[1205,838,-8,5,74]]){
    for(let i=0;i<n;i++)ground(plot(...offset(x,z,a,0,(i-(n-1)/2)*11.1),len,9.9,a),i%2?'field':'garden',-1.34)
  }
  for (const line of [
    [[-60,445],[5,409],[63,410],[83,444],[85,483],[65,509],[22,515],[23,555]],
    [[84,562],[148,558],[209,618],[288,657],[337,659],[372,609]],
    [[350,723],[397,698],[442,700],[456,715],[459,734]],
    [[953,429],[998,465],[1054,482],[1094,477]],
    [[1147,777],[1199,800],[1241,806],[1254,867],[1208,892],[1172,919]]
  ])path(line,3.7)

  const segments=streetside.flatMap((line)=>line.slice(1).map((b,i)=>[line[i],b,streetWidth(line,i)]))
  // 仅在预留的校外绿地播种，树干避让道路、车位、院落和水面。
  for(const [cx,cz,w,d,n] of [[41,427,69,23,29],[82,475,26,60,34],[138,557,54,39,27],
    [350,648,45,28,28],[446,690,28,19,25],[478,791,11,30,12],[998,453,28,48,22],
    [963,623,67,20,21],[1209,810,62,38,29],[59,33,80,21,22],[598,-6,35,13,16],
    [987,210,47,12,16],[744,782,17,34,16],[1055,715,21,36,13],[20,684,37,52,21]]){
    for(let j=0;j<n;j++){
      const a=random()*Math.PI*2,r=Math.sqrt(random()),x=cx+w*r*Math.cos(a),z=cz+d*r*Math.sin(a)
      if(segments.some(([p,q,width])=>segmentDistance([x,z],p,q)<width*.5+4.5))continue
      if(rows.some(({site})=>segmentDistance([x,z],blend(site[0],site[3],.5),blend(site[1],site[2],.5))<13.5))continue
      if(trees.some(([u,v])=>Math.hypot(u-x,v-z)<6.2))continue
      trees.push([x,z,11+random()*7])
    }
  }
  const clear=surfaces.filter(s=>['path','stream','pavement'].includes(s.kind)).map(({site})=>[
    blend(site[0],site[3],.5),blend(site[1],site[2],.5),distance(site[0],site[3])/2+1
  ])
  const planting=trees.filter(p=>!clear.some(([a,b,r])=>segmentDistance(p,a,b)<r))
  return {rows,surfaces,cars,trees:planting,lots}
}
