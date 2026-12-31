// Reference viewpoints outside the authored landmark structures. dx/dz use
// city scene units (10 metres per unit), relative to the place centre. These
// are viewing positions, not surveyed entrances. Optional target offsets point
// to a specific modelled component. The south pavilion is 压江亭, the north 挹翠亭.
const tengwangStops = [
  { name: '滕王阁主阁东侧台阶', dx: 5.1, dz: 0 },
  { name: '挹翠亭', dx: 4.75, dz: -4.32, targetDx: 0, targetDz: -4.32, targetHeight: .9 },
  { name: '压江亭', dx: 4.75, dz: 4.32, targetDx: 0, targetDz: 4.32, targetHeight: .9 },
  { name: '主阁北侧石狮', dx: 4.75, dz: -1.55, targetDx: 3.96, targetDz: -1.55, targetHeight: .45 },
  { name: '主阁南侧石狮', dx: 4.75, dz: 1.55, targetDx: 3.96, targetDz: 1.55, targetHeight: .45 },
  { name: '滕王阁主阁西侧', dx: -3.3, dz: 0 }
]
export const scenicStops = {
  tengwang: tengwangStops,
  'wangteng-park': tengwangStops,
  shengjin: [
    { name: '绳金塔南侧塔基', dx: 0, dz: 1.3 },
    { name: '绳金塔东侧塔身', dx: 1.3, dz: 0 },
    { name: '绳金塔北侧塔基', dx: 0, dz: -1.3 }
  ],
  'nanchang-star': [
    { name: '南昌之星摩天轮正面', dx: 0, dz: 2.4 },
    { name: '摩天轮东侧支架', dx: 3.2, dz: 1.9, targetDx: 1.872, targetDz: -.504, targetHeight: .5 },
    { name: '摩天轮背面', dx: 0, dz: -2.2 }
  ],
  'bayi-square': [
    { name: '八一南昌起义纪念塔南侧', dx: 0, dz: 4.7 },
    { name: '纪念塔东侧台基', dx: 4.7, dz: 0 },
    { name: '纪念塔北侧台基', dx: 0, dz: -4.7 }
  ],
  'bayi-museum': [
    { name: '江西大旅社正门外', dx: 0, dz: 2.1 },
    { name: '江西大旅社东立面', dx: 3.2, dz: 0 },
    { name: '江西大旅社西立面', dx: -3.2, dz: 0 },
    { name: '江西大旅社北立面', dx: 0, dz: -2.1 }
  ]
}
