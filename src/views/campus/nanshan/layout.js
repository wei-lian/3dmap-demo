import { point, unit, wings, footprints, mainWings } from './buildings.js'
import { hardscape, bridges, pitches, turf, streamMouth } from './grounds.js'
import { entryPaths, entryPaving } from './approaches.js'
import { directory, localWalks, services } from './directory.js'

// 地图坐标按公开航拍、迎新图和卫星图目视配准，保留米制局部坐标，避免混用不同底图经纬度。
const sites = {
  gate:[188,-66], vestibule:[159,-37], hall:[116,6], plaza:[101,0],
  east:[116,59], lab:[165,132], class:[0,-69], library:[-308,0], west:[-198,0],
  food:[3,383], dorm:[159,345], field:[61,132], hill:[-122,0], lake:[0,172],
  northGate:[45,-213], northBend:[0,-121], fork:[0,-112], northwest:[-271,-135], foreign:[-139,-137], foreignBend:[-139,-66],
  lawn:[-102,-44], willows:[-65,-67], footbridge:[-27,-81], northBank:[-49,-48],
  westGate:[-484,-120], westJct:[-320,-120], westTurn:[-283,-84], westCourt:[-255,-57], court:[-255,0],
  westSlope:[-255,95], libraryLane:[-368,0], southLane:[-368,95],
  bridgeWest:[-54,0], crossing:[0,0], science:[12,0], junction:[66,0],
  motor:[122,28], eastExit:[255,1], corner:[281,35], grotto:[249,130],
  turn:[221,132], stadium:[111,132], sports:[110,235], stands:[110,320], stadiumEnd:[110,345],
  waterfront:[0,132], southBank:[0,331], canteen:[0,342], westDorm:[-73,341],
  gymEast:[261,152], pool:[265,320], eastDorm:[260,345], dormCourt:[208,345],
  college:[110,397], eastApts:[208,397], eastService:[260,475], garden:[208,475],
  stairs:[110,475], courtyard:[22,475], palm:[13,436], front:[22,393], plot:[0,475],
  post:[4,502], parcelLane:[106,529], highriseLane:[100,565], courtTurn:[96,576.4], newlyBuilt:[105,481],
  dormLanding:[110,433],
  creek:[-20,562], bridgeEnd:[-38,625], crossStreet:[-47,663], wenlan:[-76,741], terrace:[-90,779],
  northLoop:[-50,46], overlook:[-107,73], boardwalk:[-135,123], lookout:[-121,169],
  lakeBend:[-118,218], creekPath:[-64,267], lakeEnd:[-41,315], cascade:[-35,341],
  scienceLane:[12,-93], scienceBack:[91,-33], labWalk:[116,99],
  ...Object.fromEntries(directory.map(v=>[v.id,[v.x,v.z]]))
}

// 每行从首站依次连接各路口，带宽度的道路中心线同时驱动导览、人行道与三维拾取。
const routes=[
  ['寅初路',9,'libraryLane teaching12 library court west hill bridgeWest crossing science junction plaza hall'],
  ['元培南路',7.2,'northGate northBend fork class crossing waterfront lake southBank canteen food palm plot post creek bridgeEnd crossStreet apt17 wenlan apt16 terrace'],
  ['景岳路',7.8,'hall motor east labWalk stadium lab turn grotto'],
  ['南山校门',8,'gate vestibule hall'],
  ['景岳路',6,'stadium sports stands stadiumEnd college dormLanding stairs'],
  ['体育中心北路',6.2,'waterfront field stadium'],
  ['体育中心南路',6.4,'westDorm cascade canteen apt7 stadiumEnd dorm dormCourt apt1 eastDorm'],
  ['东侧环路',5.4,'eastExit corner grotto gymEast pool eastDorm eastService apt3 garden apt6 stairs apt9 courtyard plot'],
  ['生活区步道',4,'food front courtyard'],
  ['书院路',4.6,'dormCourt eastApts garden'],
  ['书院路',4,'college eastApts'],
  ['新公寓步道',4,'stairs newlyBuilt parcelLane'],
  ['教学区西路',5.5,'westGate westJct westTurn westCourt court westSlope teaching11 southLane'],
  ['教学区北路',4,'westTurn northwest teaching10 foreign teaching9 foreignBend lawn hill'],
  ['阳明湖畔',3.5,'lawn willows northBank bridgeWest northLoop overlook boardwalk lookout lakeBend creekPath lakeEnd cascade'],
  ['湖畔小径',3,'willows footbridge fork'],
  ['教学区步道',4,'fork scienceLane teaching3 science'],
  ['教学区步道',4,'plaza scienceBack'],
  ...localWalks
]

const line = coords => coords.map(p=>point(...p))
const oval=([x,z,w,d,h])=>[...point(x,z),w*unit,d*unit,h*unit]
const track=[...point(58,237),94*unit,184*unit]
const courts=[...point(183,237),139*unit,184*unit]
const boundary=line([
  [-489,-146],[-334,-151],[-275,-162],[-118,-163],[-12,-192],[45,-220],[312,53],
  [334,82],[339,191],[293,282],[284,377],[268,480],[194,692],[55,678],[-26,676],[16,698],[37,818],[-227,825],
  [-222,762],[-169,691],[-126,633],[-153,627],[-220,688],[-248,717],[-269,701],[-199,616],
  [-391,521],[-555,436],[-645,392],[-662,380],[-664,362],[-625,305],[-563,191],
  [-518,119],[-488,66],[-472,-10]
])
const hills=[
  [-317,248,202,182,55],[-387,368,238,168,64],[-232,389,197,149,51],
  [-405,184,145,156,38],[-522,284,133,142,23],[-160,288,116,171,29],
  [-198,147,73,80,11],[301,209,64,112,38],[-111,222,55,83,22]
].map(oval)
const water=[
  // 阳明湖的北汊穿过寅初路，两岸在南端收窄成长水道。
  [[-47,-84],[-38,-85],[-32,-73],[-35,-59],[-24,-35],[-20,-16],[-20,15],[-29,39],
   [-27,65],[-34,94],[-33,129],[-30,160],[-10,182],[-16,204],[-13,218],[-20,231],[-17,259],
   [-13,282],[-11,326],[-15,336],[-26,334],[-31,310],[-30,283],[-41,263],[-62,253],
   [-80,241],[-93,221],[-107,210],[-130,202],[-145,182],[-140,177],[-123,194],[-97,202],
   [-80,216],[-68,236],[-51,246],[-39,246],[-46,219],[-42,204],[-49,183],[-55,156],
   [-96,163],[-102,148],[-97,125],[-114,116],[-117,94],[-105,83],[-87,80],[-65,74],
   [-51,58],[-42,40],[-33,26],[-34,-12],[-45,-25],[-49,-57],[-54,-72]],
  // 北侧环水草坪。
  [[-127,-101],[-112,-95],[-45,-97],[-36,-87],[-48,-85],[-109,-87],[-125,-59],[-122,-13],
   [-125,29],[-128,78],[-117,94],[-114,116],[-137,80],[-130,30],[-128,-34],[-133,-59]],
  // 南部溪流和通往文澜书院的桥。溪北侧预留新公寓组团的水岸。
  [[-253,698],[-219,649],[-168,607],[-106,565],[-67,540],[-41,541],[-8,553],[9,559],
   [16,529],[20,489],[28,489],[25,545],[26,578],[51,585],[66,603],[79,634],[111,644],
   [165,658],[184,669],[188,677],[186,683],[129,669],[83,655],[57,633],[44,610],[14,587],[-24,569],
   [-54,559],[-91,566],[-147,605],[-204,658],[-243,703],...streamMouth]
].map(line)

const details = {
  library:['13号楼 · 图书馆南山分馆','图书馆南山分馆位于西教学区13号楼，一层为书库，二层设阅览室。'],
  lab:['6号楼 · 综合实验教学楼','景岳路东侧的综合实验教学楼由多幢楼体组成，南侧高楼面向体育中心。'],
  class:['4号教学楼','沿元培南路向北，4号楼位于3号楼与临城南大道的5号楼之间。'],
  dorm:['南山公寓4幢','体育中心以南第一排公寓的中间一幢，向南可见新建高层宿舍。'],
  food:['南山食堂','从体育场南侧沿元培南路向南，折板屋顶与挑廊面向食堂广场。'],
  hall:['1号教学楼','弧形楼翼环抱入口绿地，穿过写有校名的架空门廊可到寅初路与景岳路。'],
  east:['2号楼 · 财贞楼','位于校门内广场西南侧，西临元培南路，南面是田径场。'],
  west:['7号教学楼','从校门沿寅初路向西，过阳明湖北段的桥后到达路南侧的7号楼。'],
  gate:['南山校区正门','正门朝向东北的城南大道，校名门廊和两翼弧形楼体相连。'],
  hill:['龙山步道','从寅初路西段向南眺望龙山，步道沿山脚和湖岸延伸。'],
  lake:['阳明湖','龙山和元培南路之间是阳明湖。湖畔有垂柳、木栈道与临水方亭，北端水道穿过寅初路。'],
  field:['南山田径场','田径场南北向布置，西侧是阳明湖，东侧与南山体育中心的看台相接。']
}

const additions=[
  ['newlyBuilt','秀松书院','生活','体育中心以南，沿老公寓间的步道可达11至14幢高层学生公寓。','life'],
  ['sports','南山体育中心','运动','沿田径场东侧的看台可看到两端的绿坡和上层运动平台。','scenic'],
  ['wenlan','文澜书院','生活','沿南山食堂以南的道路过桥，溪流南侧是文澜书院。','life'],
  ['northGate','文渊路入口','出入口','从文渊路入口沿元培南路向南，可依次到达教学区、阳明湖东岸和食堂。','visit'],
  ['westGate','常禧路出口','出入口','沿西教学区北侧的道路向西可到常禧路出口。','visit'],
  ...directory.map(p=>[p.id,p.name,p.category,p.story,p.tour,p.number,p.alias])
]

// 独立返回站点，避免导览增加校外站点时改变智慧园区的路网。
export function nanshanLayout() {
  const nodes=Object.fromEntries(Object.entries(sites).map(([id,p])=>[id,point(...p)]))
  const entries=entryPaths(sites)
  const streets=routes.flatMap(([name,width,way])=>way.split(' ').slice(1).map(()=>({name,width:width*unit})))
  return {
    boundary,hills,water,track,courts,buildings:footprints,scale:1/unit,
    nodes,ways:routes.map(r=>r[2]),roadInfo:streets,wings,mainWings,details,additions,services,
    extras:[],entrance:point(124,1),entries,aprons:[...hardscape(),...entryPaving(entries)],bridges,pitches,turf,unit
  }
}
