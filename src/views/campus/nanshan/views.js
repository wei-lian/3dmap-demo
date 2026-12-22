import { point, unit } from './buildings.js'

// 校内固定镜头使用和楼体相同的局部米制坐标。width 为目标位置处的可视宽度。
export const viewpoints={
  entrance:{name:'南山正门',at:[126,12,0],direction:[1,.35,-1],width:203},
  caizhen:{name:'财贞楼',at:[66,7,57],direction:[.84,.82,-1],width:183},
  laboratory:{name:'综合实验楼',at:[191,18,77],direction:[.43,.57,1],width:202},
  sports:{name:'体育中心',at:[128,5,236],direction:[-1,.79,.63],width:437},
  rooftop:{name:'屋顶球场',at:[192,8,238],direction:[1,.58,.02],width:260},
  lake:{name:'阳明湖畔',at:[-62,5,112],direction:[.98,.64,.69],width:243},
  cascade:{name:'临水方亭',at:[-104,3.7,118],direction:[1,.23,-.02],width:55},
  western:{name:'西教学区',at:[-308,7,-13],direction:[-.36,1.14,1],width:438},
  canteen:{name:'南山食堂',at:[-40,6,437],direction:[1,.6,.1],width:221},
  dormitories:{name:'公寓与食堂',at:[65,13,461],direction:[1,.93,-.37],width:473},
  wenlan:{name:'文澜书院',at:[-82,11,747],direction:[.46,.77,1],width:282}
}

// 八栋重点楼有独立的外观镜头。室内模型和校园实景使用各自的视野范围。
export const facades={
  hall:viewpoints.entrance,east:viewpoints.caizhen,lab:viewpoints.laboratory,food:viewpoints.canteen,
  class:{at:[53,9,-69],direction:[-.52,.86,.85],width:97},
  library:{at:[-306,7,-37],direction:[.42,.76,1],width:133},
  west:{at:[-198,7,27],direction:[.36,.61,-1],width:128},
  dorm:{at:[159,10,371],direction:[.29,1.13,1],width:115}
}

export const shortNames={
  hall:'1号楼',east:'财贞楼',class:'4号楼',west:'7号楼',library:'图书馆南山分馆',
  lab:'6号楼',food:'南山食堂',dorm:'公寓4幢',sports:'体育中心',gate:'南山正门',field:'田径场'
}

// 独立保存楼名、地标和导览入口的锚点，正门和体育中心不会被放在路口上。
export function anchor(campus,id) {
  const v=campus.places[id]?.wing
  if(v)return [v.x,v.h+1,v.z]
  const b=campus.buildings.find(row=>row.id===id)
  if(b && id!=='hall') return [b.x,b.height+4,b.center]
  const data={
    hall:[124,23,1],gate:[183,6,-59],field:[58,4,237],sports:[168,16,231],
    hill:[-221,47,244],lake:[-65,3,127],wenlan:[-83,21,740],newlyBuilt:[101,30,556]
  }[id]
  if(!data)return [campus.nodes[id][0],4,campus.nodes[id][1]]
  const [x,z]=point(data[0],data[2])
  return [x,data[1]*unit,z]
}

// 地面看台、楼群及山体共同限定全景。按屏幕横纵比取景，避免校门和南端宿舍被裁掉。
export function campusFrame(campus) {
  return [...campus.boundary.map(([x,z])=>[x,1,z]),
    ...campus.wings.map(({x,z,base,h})=>[x,h+base+6,z]),
    ...campus.hills.map(([x,z,,,h])=>[x,h+13,z])]
}
