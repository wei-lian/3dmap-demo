// 楼号按迎新图。站点设于楼边的可通行道路上，外观和搜索始终指向楼体。
const schools=[
  [3,12,-26,'1号楼与元培南路之间，4号楼南侧。'],
  [5,22,-119,'北侧斜向教学楼，靠近文渊路入口。'],
  [8,-181,-9,'西教学区寅初路北侧，与路南的7号楼相对。'],
  [9,-137,-73,'8号楼北侧，西邻10号楼。'],
  [10,-222,-137,'西教学区北侧的折角楼，靠近常禧路方向。'],
  [11,-316,95,'图书馆南山分馆以南，靠近龙山山脚。'],
  [12,-339,0,'西教学区11号楼和13号楼之间。'],
  [14,-373,-43,'西侧三排楼中最北一排，13号楼以西。'],
  [15,-373,6,'西侧教学组团中间一排，12号楼以西。'],
  [16,-373,55,'西侧教学组团南排，11号楼以西。']
]
const apartments=[
  [1,233,345],[2,234,397],[3,234,475],[5,158,433],[6,158,475],
  [7,60,345],[8,61,391],[9,63,475],[10,-96,350],[11,62,481],[12,76,576.4],
  [13,143,481],[14,77,595],[15,-66,726],[16,-80,761],
  [17,-76,719],[18,-90,754],[19,-166,780]
]

// 教学楼、公寓和书院名称允许按不同写法查询，避免“13号楼”误指公寓。
const aliases={
  library:'13号教学楼 图书馆 南山分馆',lab:'6号教学楼 6号综合楼 6A 6B 6C 综合实验教学楼',
  class:'4号楼',dorm:'南山公寓4幢 4幢宿舍 4号宿舍 学生公寓',food:'南山餐厅 南山食堂',
  hall:'1号楼 门楼',east:'2号教学楼 财贞楼',west:'7号楼 报告厅',
  hill:'龙山步道 山脚步道',lake:'湖畔栈道 阳明湖',gate:'南山大门 校门 城南大道900号',
  sports:'体育场 屋顶球场 篮球场 网球场 足球场',field:'田径场 操场',
  westGate:'西门 常禧路出口',northGate:'北门 文渊路入口 文湖路入口'
}
const coreNumbers={hall:1,east:2,class:4,lab:6,west:7,library:13,dorm:4}

// 号楼与宿舍分开匹配。整段数字比较可避免“1号楼”命中“11号楼”。
export function searchNanshan(sites,query) {
  const clean=s=>s.normalize('NFKC').toLowerCase().replace(/[\s·-]/g,'')
  const key=clean(query)
  if(!key)return []
  const digits=key.match(/\d+/)?.[0]
  return sites.filter(p=>{
    const n=p.number??coreNumbers[p.id]
    if(digits && n && Number(digits)!==n)return false
    const housing=p.id==='dorm'||p.id.startsWith('apt')
    const keywords=n ? (housing ? ['宿舍'+n,'公寓'+n,'学生公寓'+n+'幢'] : [n+'号楼',n+'号教学楼','教学楼'+n]) : []
    return [p.name,p.alias,aliases[p.id],p.profile?.service,p.category,p.id,...keywords].some(s=>s&&clean(s).includes(key))
  })
}

// 屋顶编号取该楼最大的主体，架空走廊、侧翼不重复标号。
export function numberedBlocks(campus) {
  const result=[]
  for (const site of campus.sites) {
    const number=site.number??coreNumbers[site.id]
    if(!number)continue
    const housing=site.id==='dorm'||site.id.startsWith('apt')
    const main=campus.mainWings[site.id]??campus.wings.filter(v=>v.id===site.id&&!v.base)
      .sort((a,b)=>b.w*b.d-a.w*a.d)[0]
    result.push({id:site.id,number,housing,main})
  }
  return result
}
export const directory=schools.map(([n,x,z,story])=>({
  id:'teaching'+n,x,z,name:n+'号教学楼',number:n,category:'教学',story,alias:n+'号楼',tour:'visit'
}))
for(const [number,x,z] of apartments){
  const group=number>=15?'文澜书院':number>=11?'秀松书院':number===10?'仲申书院':'南山公寓'
  const zone=number>=15?'主生活区以南，过溪后沿步道抵达。':number>=11?'南山生活区南侧的高层公寓组团。':
    number===10?'阳明湖南端，食堂西北侧。':'体育中心南侧的六层公寓组团。'
  directory.push({id:'apt'+number,x,z,number,name:group+number+'幢',category:'生活',tour:'life',
    story:group+number+'幢，'+zone,alias:'公寓'+number+'幢 '+number+'幢宿舍 '+number+'号宿舍'})
}

export const localWalks=[
  ['教学区步道',3.2,'northBend teaching5'],
  ['西教学区步道',3.2,'west teaching8'],
  ['西教学区步道',3.4,'teaching14 libraryLane teaching15 teaching16 southLane'],
  ['公寓步道',3.4,'eastApts apt2'],
  ['公寓步道',3.4,'college apt8 front'],
  ['公寓步道',3.4,'dormLanding apt5'],
  ['公寓步道',3.4,'westDorm apt10'],
  ['秀松书院步道',3.2,'apt11 newlyBuilt apt13'],
  ['秀松书院步道',3.2,'parcelLane highriseLane courtTurn apt12 apt14'],
  ['文澜书院步道',3.4,'apt17 apt15'],
  ['文澜书院步道',3.4,'apt16 apt18'],
  ['文澜书院步道',3.4,'terrace apt19']
]

// 仅覆盖南山校区的后勤站点。步行终点沿用公寓外的通道，营业时间以现场为准。
export const services={
  parcel:{at:'apt12',tour:'service',tip:'绍大邮局快递服务点位于南山12幢学生公寓架空层南侧。'},
  shop:{at:'apt7',name:'校园超市',tour:'service',tip:'南山7幢学生公寓底层设有校园超市，13幢底层也设有超市。'},
  shuttle:{at:'gate',name:'校门停靠点',service:'校车站 · 示意',tip:'以南山校区正门作为示意集合点。实际乘车点和班次请查看校方通知。'}
}
