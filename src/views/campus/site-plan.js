import { streetWidth } from './nanshan/neighborhood.js'
import { approach, blend, contains, distance, randomStream } from './district-layout.js'
import { roadWidth } from './campus-data.js'
import { siteClearance, siteGroups } from './nanshan/grounds.js'

export const treeHeight = { camphor: 24, ginkgo: 23, cedar: 26, grove: 20 }
export const roadSurface = 1.725

// 道路局部坐标同时用于铺装与行走。正横向指向道路左侧。
function streetAxes(streets, widths) {
  return streets.map(([[x,z],[u,v]],index)=>{
    const length=Math.hypot(u-x,v-z), dx=(u-x)/length, dz=(v-z)/length
    return {x,z,index,length,dx,dz,width:widths?.[index]?.width??roadWidth,angle:-Math.atan2(dz,dx),
      point:(s,t)=>[x+dx*s-dz*t,z+dz*s+dx*t]}
  }).filter(road=>road.length>0)
}

function onOtherRoad(streets,current,px,pz,margin) {
  return streets.some(road=>{
    if(road===current)return false
    const {x,z,length,dx,dz}=road
    const s=Math.max(0,Math.min(length,(px-x)*dx+(pz-z)*dz))
    return (px-x-dx*s)**2+(pz-z-dz*s)**2<(roadWidth/2+margin)**2
  })
}

function segmentDistance2(a,b,c,d) {
  const cross=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0])
  const pointDistance=(p,q,r)=>{
    const x=r[0]-q[0],z=r[1]-q[1]
    const t=Math.max(0,Math.min(1,((p[0]-q[0])*x+(p[1]-q[1])*z)/(x*x+z*z||1)))
    return (p[0]-q[0]-t*x)**2+(p[1]-q[1]-t*z)**2
  }
  if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)return 0
  return Math.min(pointDistance(a,c,d),pointDistance(b,c,d),pointDistance(c,a,b),pointDistance(d,a,b))
}

function sidewalkSections(road,streets,side) {
  const pieces=Math.max(1,Math.round((road.length-23)/13))
  const step=(road.length-23)/pieces, sections=[]
  if(step<=0)return sections
  for(let k=0;k<pieces;k++){
    const s=11.5+(k+.5)*step
    if(onOtherRoad(streets,road,...road.point(s,side*(road.width/2+2)),2.2))continue
    // 整块铺装都要避开交叉道路，斜交时仅检查中心会留下越界的路面。
    const offset=side*(road.width/2+2.15)
    const a=road.point(s-step/2,offset),b=road.point(s+step/2,offset)
    if(streets.some(other=>other!==road&&segmentDistance2(a,b,
      [other.x,other.z],other.point(other.length,0))<(roadWidth/2+2.3)**2))continue
    sections.push({s,step,k})
  }
  return sections
}

// 只使用实际铺装的连续段，并在家具周围留出人物和转身空间。
export function sidewalkWalkways(streets,props=[],widths) {
  const axes=streetAxes(streets,widths), walks=[]
  for(const road of axes)for(const side of [-1,1]){
    const sections=sidewalkSections(road,axes,side), runs=[]
    for(const section of sections){
      const last=runs.at(-1)
      if(last&&last.k+1===section.k){
        last.end=section.s+section.step/2-.085
        last.k=section.k
      }else runs.push({start:section.s-section.step/2+.085,end:section.s+section.step/2-.085,k:section.k})
    }
    const offset=side*(road.width/2+2.15)
    const blocked=props.flatMap(p=>{
      const dx=p.x-road.x,dz=p.z-road.z
      const s=dx*road.dx+dz*road.dz, t=-dx*road.dz+dz*road.dx
      return Math.abs(t-offset)<p.radius+1.6 ? [[s-p.radius-2,s+p.radius+2]] : []
    }).sort((a,b)=>a[0]-b[0])
    for(const run of runs){
      let cursor=run.start+2, end=run.end-2
      const add=(lo,hi)=>{
        // 两端还有约一单位的圆弧，短段不适合自然转身。
        if(hi-lo>=24)walks.push({...road,side,offset,start:lo,end:hi,
          y:1.87+.012*(road.index%11)})
      }
      for(const [lo,hi] of blocked){
        if(hi<=cursor||lo>=end)continue
        add(cursor,Math.min(end,lo))
        cursor=Math.max(cursor,hi)
      }
      add(cursor,end)
    }
  }
  return walks
}

// 校门开口沿入校方向旋转。种树、灯杆和街道家具共用同一退界。
export function gateBounds(campus) {
  const alongX = ['hexi','hedong','nanshan'].includes(campus.key)
  return [...campus.nodes.gate, ...(alongX ? [19,92] : [92,19])]
}

// 树根略埋入斜坡，树高按树种的真实网格尺寸折算。
export function treePlacement(tree) {
  const s = tree.h / treeHeight[tree.name]
  const width=s*(tree.spread??1)
  return { ...tree, y: tree.y-.45, sx:width, sy:s, sz:width }
}

// 配楼依旧以底图原占地为准。运动场上的九个球场复用同一个模型。
export function extraBuildings(campus) {
  return campus.extras.map(([x,z,w,d], i) => ({
    name: d>32 ? 'residence' : i%3===0 ? 'shop' : 'courtyard',
    x, z, y: -.12, sx: w/66, sy: d>32 ? .58 : .74, sz: d/38, angle: z>680 ? Math.PI : 0
  }))
}

export function outdoorFacilities(campus) {
  if (campus.wings) return siteGroups.map(name=>({name,x:0,y:0,z:0}))
  const [x,z,w,d]=campus.track
  const [gx,gz]=campus.nodes.gate
  const facilities=[{name:'track',x,y:0,z,sx:w/131,sz:d/168},
    {name:'gate',x:gx,y:0,z:gz,angle:gateBounds(campus)[2]===19?Math.PI/2:0}]
  if (campus.courts) {
    const [a,b,width,depth]=campus.courts
    for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) {
      facilities.push({name:'court',x:a+i*width/3,y:0,z:b+j*depth/3,sx:width/130,sz:depth/163})
    }
  }
  return facilities
}

// 整个地块使用可重复的随机序列。保证换校区、切昼夜和重新载入时住宅不跳动。
export function homeFor(site, floors, pitched, facing, seed) {
  const [a, b, c, d] = site
  const x = (a[0] + b[0] + c[0] + d[0]) / 4
  const z = (a[1] + b[1] + c[1] + d[1]) / 4
  const random = randomStream(1 + Math.abs(Math.round(x * 51437 + z * 19603 + seed * 1789)) % 2147483645)
  const name = pitched || floors <= 3 ? (random() < .47 ? 'shop' : 'courtyard')
    : floors >= 8 || (floors >= 6 && random() < .33) ? 'tower' : 'residence'
  const length = distance(a, b), tx = (b[0] - a[0]) / length, tz = (b[1] - a[1]) / length
  let w = Math.min(94, length, distance(c, d))
  let depth = Math.min(55, distance(a, d), distance(b, c))
  // 斜街坊按四条边的法向投影约束整个包围盒，屋檐与阳台也要在地块内。
  let fit = 1
  site.forEach(([u, v], i) => {
    const [px, pz] = site[(i + 1) % 4]
    const nx = v - pz, nz = px - u
    const extent = (w * Math.abs(nx * tx + nz * tz) + depth * Math.abs(nz * tx - nx * tz)) / 2
    fit = Math.min(fit, Math.abs(nx * (x - u) + nz * (z - v)) / extent)
  })
  w *= fit * (.93 + .065 * random())
  depth *= fit * (.96 + .038 * random())
  const typical = { courtyard: 2, shop: 3, residence: 5, tower: 9 }[name]
  const scaleY = Math.min(1.29, Math.max(.8, floors / typical)) * (.97 + .06 * random())
  return { name, x, y: -1.19, z, angle: -Math.atan2(tz, tx) + (facing < 0 ? Math.PI : 0),
    sx: w / 66, sy: scaleY, sz: depth / 38, tint: .79 + random() * .24 }
}

// 住宅面向较近的街区边界。远处继续使用街坊合并网格。
export function plotHouse(lot, plot, seed) {
  const [a, b, c, d] = lot.corners
  const center = plot.site[0].map((v, i) => (v + plot.site[2][i]) * .5)
  const upper = Math.abs((center[0]-a[0])*(b[1]-a[1])-(center[1]-a[1])*(b[0]-a[0])) / distance(a,b)
  const lower = Math.abs((center[0]-c[0])*(d[1]-c[1])-(center[1]-c[1])*(d[0]-c[0])) / distance(c,d)
  return homeFor(plot.site, plot.floors, lot.oldTown, upper < lower ? -1 : 1, seed)
}

// 街坊、公园和接驳路分别播种，统一检查树干与其他地物的退界。
// 将路段、斜地块和房屋都表示为有方向的矩形，按 128 单位网格查找邻近物。
export function avenuePlanting(campus, roads, houses, candidates, edge) {
  const grid = new Map()
  const cell = n => Math.floor(n/128)
  const key = (i,j) => i*1024+j
  function reserve(x,z,w,d,yaw=0) {
    const c=Math.cos(yaw), s=Math.sin(yaw)
    const a=Math.abs(c)*w+Math.abs(s)*d, b=Math.abs(s)*w+Math.abs(c)*d
    const obstacle = {x,z,w,d,c,s}
    for(let i=cell(x-a);i<=cell(x+a);i++)for(let j=cell(z-b);j<=cell(z+b);j++){
      const k=key(i,j)
      if(!grid.has(k))grid.set(k,[])
      grid.get(k).push(obstacle)
    }
  }
  function street([x,z],[u,v],width) {
    reserve((x+u)/2,(z+v)/2,Math.hypot(u-x,v-z)/2+width/2,width/2+1.5,-Math.atan2(v-z,u-x))
  }
  for (const {a,b,main} of roads) street(a,b,main?31:18)
  for (const [a,b] of campus.streets) street(a,b,roadWidth+9)
  for (const route of approach(campus)) {
    for(let i=1;i<route.length;i++)street(route[i-1],route[i],edge?Math.max(14,streetWidth(route,i)):14)
  }
  for(const lot of edge?.lots??[])reserve(lot.x,lot.z,lot.w/2+1.4,lot.d/2+1.4,-lot.angle*Math.PI/180)
  for(const {site,kind} of edge?.surfaces??[]){
    if(kind==='stream'||kind==='path')street(blend(site[0],site[3],.5),blend(site[1],site[2],.5),distance(site[0],site[3]))
  }
  for (const h of houses) {
    reserve(h.x,h.z,33*h.sx+1.6,19*h.sz+1.6,h.angle)
    const {width,end}=h.entrance
    reserve(h.x+Math.sin(h.angle)*end/2,h.z+Math.cos(h.angle)*end/2,width/2+1,end/2+1,h.angle)
  }
  const bounds=[...campus.extras,gateBounds(campus),campus.track,...campus.buildings.map(b=>[b.x,b.center+7,b.w+10,b.d+27])]
  if(campus.courts)bounds.push(campus.courts)
  for(const [x,z,w,d] of bounds)reserve(x,z,w/2+1.6,d/2+1.6)
  return candidates.filter(({x,z})=>{
    if(edge&&contains(campus.boundary,[x,z]))return false
    const nearby=grid.get(key(cell(x),cell(z))) || []
    for(const m of nearby) {
      const dx=x-m.x, dz=z-m.z
      if(Math.abs(dx*m.c-dz*m.s)<m.w && Math.abs(dx*m.s+dz*m.c)<m.d)return false
    }
    reserve(x,z,4.8,4.8)
    return true
  })
}

// 路灯、坐凳和种植池统一从路缘退出，给路口、建筑、岸线和游戏角色留出空间。
export function streetscape(campus) {
  const props = [], strips = [], lamps = []
  const bounds = [...campus.extras, campus.track, gateBounds(campus),
    ...campus.buildings.map(b => [b.x, b.center + 7, b.w + 8, b.d + 27])]
  if (campus.courts) bounds.push(campus.courts)
  const streets=streetAxes(campus.streets,campus.roadInfo)
  const outside=campus.wings && siteClearance(campus)
  // 门前两车道及中央绿带由同一组弧廊坐标生成，避免通用分段路缘覆盖车道。
  const hasSidewalk=road=>!outside || (road.width>=4 && campus.roadInfo[road.index].name!=='南山校门')
  function clear(x, z, radius, current) {
    if (outside && outside(x,z)<radius) return false
    return !bounds.some(([u,v,w,d]) => Math.abs(x-u)<w*.5+radius && Math.abs(z-v)<d*.5+radius) &&
      !onOtherRoad(streets,current,x,z,radius+.6) &&
      !props.some(p => (x-p.x)**2 + (z-p.z)**2 < (radius + p.radius + 2)**2)
  }
  for (const road of streets) {
    const trim=road.width/2, ratio=road.width/roadWidth
    const propScale=outside ? .29 : 1
    if (!hasSidewalk(road)) continue
    const roadIndex=road.index
    const {length, angle, point} = road
    const mark = (along, offset, y, w, h, d, color) => {
      const [x,z] = point(along,offset)
      // Adjacent sidewalks meet at different elevations at junctions.
      strips.push({x,y:y+(h>0?.012*(roadIndex%11):0),z,w,h,d,color,angle})
    }
    // 油漆是贴着路面的薄层，高度为零。分开微小偏移，避免标线交叠时闪烁。
    const paint = (s,t,w,d,color) => mark(s,t,roadSurface+.007+(strips.length%13)*.0006,w,0,d,color)
    for (const side of [-1,1]) {
      // 间隔式路缘与人行道切缝，交叉口留通行带。
      const pieces = Math.max(1, Math.round((length - 23)/13))
      const step = (length - 23)/pieces
      const paved = new Set()
      const supported = (s,r) => {
        if(step<=0) return false
        const index=t=>Math.floor((t-11.5)/step)
        for(let i=index(s-r); i<=index(s+r); i++) if(!paved.has(i)) return false
        return true
      }
      for (const {s,k} of sidewalkSections(road,streets,side)) {
        paved.add(k)
        // 铺装向下嵌入路基，路口侧面也有实体支撑。
        mark(s,side*(trim+2.15),1.39,step-.17,.96,4.45,'#a5b0ae')
        mark(s,side*(trim+.18),1.85,step-.08,.58,.73,'#d3d5c8')
        paint(s,side*(trim-.9*ratio),step,.31*ratio,'#b4c8c7')
      }
      if (length > 75) {
        const at = side===1 ? 16 : length-16
        if (!onOtherRoad(streets,road,...point(at,0),2)) {
          for (let j=-3;j<=3;j++) paint(at,j*2.41*ratio,5.43*Math.sqrt(ratio),1.18*ratio,'#e8eadc')
          paint(at+side*4.8*ratio,side*4.41*ratio,.69*ratio,7.23*ratio,'#dee2d3')
        }
      }
      const yaw = angle + (side>0 ? Math.PI : 0)
      for (let s = side===1 ? 26 : 61; s<length-15; s+=76) {
        const [x,z] = point(s,side*(trim+3.16))
        if (!supported(s,1.2) || !clear(x,z,1.2,road)) continue
        props.push({name:'lantern',x,y:outside?1.85+.012*(roadIndex%11):1.85,z,angle:yaw,radius:1.2,sx:propScale,sy:propScale,sz:propScale})
        lamps.push(point(s,side*(trim-1.38*ratio)))
      }
      if (length>80) {
        const start = length * (side===1 ? .43 : .58)
        for (const [name, delta, r] of [['bench',0,5.7],['bin',9.8,2.4],['planter',-11.6,4.2]]) {
          const ds=delta*Math.sqrt(propScale),radius=r*propScale
          const [x,z] = point(start+ds,side*(trim+2.81))
          if (!supported(start+ds,radius) || !clear(x,z,radius,road)) continue
          props.push({name,x,y:outside?1.86+.012*(roadIndex%11):1.86,z,angle:yaw,radius,sx:propScale,sy:propScale,sz:propScale})
        }
      }
    }
    for (let s=28; s<length-23; s+=14) {
      if (!onOtherRoad(streets,road,...point(s,0),0)) paint(s,0,6.4*Math.sqrt(ratio),.5*ratio,'#edd18b')
    }
  }
  return {props,strips,lamps,walkways:sidewalkWalkways(campus.streets,props,campus.roadInfo).filter(hasSidewalk)}
}
