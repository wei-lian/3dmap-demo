import { point, unit } from './buildings.js'

// 山路依据公示总平面的等高线与小径描摹。仅作地景，未确认通行的支路不进入导航图。
const paths=[
  [[-463,74],[-442,81],[-460,98],[-472,115],[-470,159],[-475,223],[-487,251],[-520,275],
   [-552,278],[-562,292],[-551,326],[-575,340],[-603,357],[-644,349]],
  [[-592,350],[-583,381],[-536,363],[-501,357],[-462,344],[-436,351],[-401,372]],
  [[-250,93],[-260,118],[-282,142],[-269,150],[-236,145],[-228,129],[-210,120],[-185,124],
   [-161,114],[-134,98]],
  [[-227,134],[-222,153],[-215,171],[-230,207],[-210,247],[-216,273],[-242,286],
   [-257,310],[-240,346],[-252,371],[-283,384],[-309,397],[-328,381],[-352,373]],
  [[-216,177],[-200,173],[-171,185],[-135,172],[-124,177]],
  [[-287,385],[-257,393],[-247,419],[-259,449],[-290,448],[-310,476],[-339,480],[-385,484],[-414,506]],
  [[-260,446],[-255,473],[-239,489],[-204,499],[-149,490],[-105,492],[-81,479],[-87,448]],
  [[-131,349],[-115,363],[-99,356],[-102,334]],
  [[-122,332],[-105,306],[-81,290],[-64,267]]
]

// Catmull-Rom 分段平滑，在折返的山路上保留局部转折。
function trail(nodes) {
  const result=[]
  for(let i=0;i<nodes.length-1;i++){
    const a=nodes[Math.max(0,i-1)], b=nodes[i], c=nodes[i+1], d=nodes[Math.min(i+2,nodes.length-1)]
    const count=Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/1.68)
    for(let j=0;j<count;j++){
      const t=j/count
      const axis=k=>b[k]+.5*t*((c[k]-a[k])+t*(2*a[k]-5*b[k]+4*c[k]-d[k]+t*(3*(b[k]-c[k])+d[k]-a[k])))
      result.push(point(axis(0),axis(1)))
    }
  }
  result.push(point(...nodes.at(-1)))
  return result
}

export const trails=paths.map(trail)
// 栈道沿阳明湖东岸弯折。方亭、叠石和柳岸按现场照片推估，不作为独立导航点。
export const garden={
  deck:[[-24,37],[-28,50],[-27,65],[-34,95],[-33,127],[-31,160],[-16,177],[-9,178]],
  trees:[[-19,49],[-20,61],[-22,75],[-25,86],[-24,98],[-24,111],[-23,124],[-22,137],[-23,149],[-20,160],[-14,166]],
  pavilion:[-97,122],cascade:[-116,113],steps:[[-96,125],[-93,137],[-99,150],[-104,151]],
  beds:[[-77,139,13,4,-12],[-57,96,12,3.5,18]]
}

// 平面网格只登记树根需要避让的区域，避免每棵树扫描整条山路。
const cells=new Map()
const key=(x,z)=>Math.floor(x/10)*512+Math.floor(z/10)
function register([x,z],size) {
  const a=key(x,z)
  if(!cells.has(a))cells.set(a,[])
  cells.get(a).push({x,z,size})
}
for(const path of trails)for(let j=0;j<path.length;j+=2)register(path[j],1.61)
for(const v of garden.trees)register(point(...v),2.2)
register(point(...garden.pavilion),5.6)
register(point(...garden.cascade),7.3)
export function inGarden(x,z,r) {
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    const list=cells.get(key(x,z)+i*512+j)
    if(list?.some(p=>(p.x-x)**2+(p.z-z)**2<(p.size+r)**2))return true
  }
  return false
}

// 取山坡两个三角面的插值高程，沿路径法向分别计算左右两侧的高度。
export function trailSurface(elevation) {
  return trails.map((line,index)=>line.map(([x,z],j)=>{
    const a=line[Math.max(0,j-1)], b=line[Math.min(line.length-1,j+1)]
    const dx=b[0]-a[0],dz=b[1]-a[1]
    const scale=unit*1.29/Math.hypot(dx,dz)
    return [-1,0,1].map(side=>{
      const u=x-dz*side*scale,v=z+dx*side*scale
      return [u,elevation(u,v)+.12+index*.008,v]
    })
  }))
}
