// 示意坐标以画布左上角为原点，x 向东，z 向南。门前的道路节点与建筑中心分开。
export const sites = [
  ['gate','南门',600,780,'从校名石和门廊之间出发，沿中轴向北看，尽头是图书馆的钟塔。'],
  ['history','校史馆',480,685,'从老照片、手稿与毕业纪念册里，寻找绍兴这座城市与大学共同的记忆。'],
  ['field','田径场',235,465,'顺着红色跑道漫步半圈，看绿茵场上的训练和看台边的树影。'],
  ['dorm','学生公寓',235,245,'走过树荫下的生活街区，楼前的小广场是同学们约伴出发的地方。'],
  ['lab','科研中心',480,245,'透过连廊的玻璃幕墙，可以看到实验空间与共享研讨区相互连接。'],
  ['stats','统计学院',720,245,'这里是数据分析与应用统计的学习空间，沿着大厅长廊了解学生研究项目。'],
  ['gym','体育馆',965,245,'轻盈的屋盖跨过室内球场，比赛日的欢呼声会传到林荫道上。'],
  ['class','教学楼',965,465,'在阶梯教室与开放走廊之间，体验一次课间十分钟的校园节奏。'],
  ['arts','艺术中心',965,685,'展廊与小剧场相连，散步时可以在门前停下看看近期的作品展。'],
  ['lake','镜湖',720,685,'沿湖畔看柳枝掠过水面，回头能望见钟塔倒映在水中。'],
  ['library','图书馆',600,465,'校园中轴上的钟塔是辨认方向的好地标。拾级而上，穿过门廊就是阅览大厅。'],
  ['food','学生食堂',235,685,'跟着饭菜的香气走进食堂，给这趟漫步留一点品尝绍兴风味的时间。']
].map(([id,name,x,z,story]) => ({ id,name,x,z,story,center: z === 780 ? z : z-81 }))
export const places = Object.fromEntries(sites.map(s => [s.id,s]))

// 宽、深、层数和业务指标均为演示参数，设备的局部坐标按楼层和机位生成。
const models = [
  ['dorm',156,85,6,328,464], ['lab',148,96,5,94,821],
  ['stats',145,89,6,235,392], ['gym',177,114,3,85,321],
  ['library',238,120,5,486,692], ['class',175,89,5,354,485],
  ['food',155,101,3,196,581], ['history',150,89,3,53,173],
  ['arts',159,98,4,74,294]
]
export const buildings = models.map(([id,w,d,floors,people,kwh],i) => ({
  ...places[id], w,d,floors,people,kwh,
  devices: Array.from({length:floors},(_,j)=>({
    id: id.toUpperCase()+'-0'+(j+1), floor:j+1,
    name:['配电柜','环境监测仪','空调机组','网络机柜','智能电表','新风机组'][j],
    state: (i===1 && j===2 || i===6 && j===0) ? '预警' : i===0 && j===4 ? '离线' : '在线',
    x:w * (j%2 ? .22 : -.22), z:d*.17
  }))
}))
export const streets = [
  ...[245,465,685].map(z=>[[65,z],[1135,z]]),
  ...[115,365,835,1085].map(x=>[[x,50],[x,780]]),
  [[600,465],[600,820]], [[115,50],[1085,50]], [[115,780],[1085,780]]
]
export const routes = {
  normal: {name:'普通路线', stops:[]},
  scenic: {name:'景观路线', stops:['gate','lake','arts','class','library','field','food','history','dorm','lab','stats','gym']},
  visit: {name:'参观路线', stops:['gate','history','library','stats','lab','dorm','field','food','lake','arts','class','gym']}
}
export const tour = ['gate','history','library','stats','class','lake','arts','gate']

// 在进入场景前拒绝重复标识、越界坐标、无效楼层、无效状态和未知站点。
export function validateCampus(points=sites,blocks=buildings) {
  const ids=new Set()
  for(const p of points) {
    if (!p.id || !p.name || ids.has(p.id) || !Number.isFinite(p.x) || !Number.isFinite(p.z)
      || p.x<0 || p.x>1200 || p.z<0 || p.z>820) throw Error('地点数据无效：'+p.id)
    ids.add(p.id)
  }
  const unique=new Set()
  for (const b of blocks) {
    if(!ids.has(b.id) || unique.has(b.id) || !Number.isInteger(b.floors) || b.floors<1
      || ![b.w,b.d,b.people,b.kwh].every(n=>Number.isFinite(n)&&n>=0) || !b.w || !b.d
      || b.x<b.w/2 || b.x+b.w/2>1200 || b.center<b.d/2 || b.center+b.d/2>820) throw Error('建筑数据无效：'+b.id)
    unique.add(b.id)
    for (const device of b.devices) {
      const {id,floor,state,x,z}=device
      if (!id || unique.has(id) || !Number.isInteger(floor) || floor<1 || floor>b.floors ||
        !['在线','预警','离线'].includes(state) || !(Math.abs(x)<b.w/2 && Math.abs(z)<b.d/2)) throw Error('设备数据无效：'+id)
      unique.add(id)
    }
  }
  for (const id of [...tour,...routes.scenic.stops,...routes.visit.stops]) if(!ids.has(id)) throw Error('未知站点：'+id)
}
validateCampus()
