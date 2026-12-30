import { ShapeUtils, Vector2 } from 'three'

export const extent = 320
const { abs, min, max, hypot } = Math
export function inside(ring, x, z) {
  let odd = false
  for (let i=0, j=ring.length-1; i<ring.length; j=i++) {
    const [ax,az] = ring[i], [bx,bz] = ring[j]
    if ((az > z) !== (bz > z) && x < ax + (bx-ax)*(z-az)/(bz-az)) odd = !odd
  }
  return odd
}

// Guard the whole edge, not just the vertices of a long facade.
export function touches(ring, x, z, radius) {
  if (inside(ring,x,z)) return true
  return ring.some(([a,b],i)=>{
    const [c,d]=ring[(i+1)%ring.length]
    const t=max(0,min(1,((x-a)*(c-a)+(z-b)*(d-b))/((c-a)**2+(d-b)**2)))
    return hypot(x-a-t*(c-a),z-b-t*(d-b))<radius
  })
}

function clipSide(ring, axis, s, limit) {
  const out = []
  let a = ring.at(-1)
  for (const b of ring) {
    const da = s*a[axis]-limit, db = s*b[axis]-limit
    if (da*db < 0) {
      const t = da / (da-db)
      out.push([a[0]+t*(b[0]-a[0]), a[1]+t*(b[1]-a[1])])
    }
    if (db <= 0) out.push(b)
    a = b
  }
  return out
}

export function clipped(points, limit = extent) {
  let ring = points
  for (const i of [0,1]) for (const s of [-1,1]) ring=clipSide(ring,i,s,limit)
  return ring.filter(([x,z],i,a) => hypot(x-a[(i+1)%a.length][0],z-a[(i+1)%a.length][1])>.0001)
}

export function triangles(rings) {
  const [outer, ...holes] = rings.map(r => r.map(([x,z]) => new Vector2(x,z)))
  return ShapeUtils.triangulateShape(outer, holes)
}

function localRing(raw, x, z, limit=extent) {
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
  for (let i=0; i<raw.length; i+=2) {
    left=min(left,raw[i]);right=max(right,raw[i]);top=min(top,raw[i+1]);bottom=max(bottom,raw[i+1])
  }
  if (left>x+limit||right<x-limit||top>z+limit||bottom<z-limit) return []
  const pts=[]
  for (let i=0; i<raw.length; i+=2) pts.push([raw[i]-x,raw[i+1]-z])
  return clipped(pts,limit)
}

function segment(ax,az,bx,bz,rank) {
  const length = hypot(bx-ax,bz-az)
  if (length<.01) return
  const u=(bx-ax)/length, v=(bz-az)/length
  return {ax,az,bx,bz,length,u,v,rank,
    point(t,offset=0){ return [ax+u*t-v*offset,az+v*t+u*offset] },
    distance(x,z) {
      const t=min(length,max(0,(x-ax)*u + (z-az)*v))
      return hypot(x-ax-t*u,z-az-t*v)
    }}
}

function lines(paths,x,z,limit=extent+20) {
  const result = []
  for (const [rank,p] of paths) for(let i=2;i<p.length;i+=2) {
    const a=p[i-2]-x,b=p[i-1]-z,c=p[i]-x,d=p[i+1]-z
    if (min(a,c)>limit || max(a,c)<-limit || min(b,d)>limit || max(b,d)<-limit) continue
    const line=segment(a,b,c,d,rank)
    if (!line) continue
    let start=0,end=line.length
    for (const [v,r] of [[a,line.u],[b,line.v]]) {
      if (abs(r)<1e-9) continue
      const first=(-limit-v)/r,second=(limit-v)/r
      start=max(start,min(first,second));end=min(end,max(first,second))
    }
    if (end-start<.2) continue
    result.push(segment(...line.point(start),...line.point(end),rank))
  }
  return result
}

// A road name can span separate towns. Project the atlas selection onto a
// real segment near its labelled centre and leave room before the next turn.
function anchor(road) {
  let best=Infinity, result
  for (const p of road.paths) for (let j=2;j<p.length;j+=2) {
    const line=segment(p[j-2],p[j-1],p[j],p[j+1],road.rank)
    if (!line) continue
    const x=Number.isFinite(road.x)?road.x*1000:line.ax
    const z=Number.isFinite(road.z)?road.z*1000:line.az
    const inset=min(line.length*.5,76)
    const at=min(line.length-inset,max(inset,(x-line.ax)*line.u+(z-line.az)*line.v))
    const [a,b]=line.point(at)
    const score=hypot(x-a,z-b)-inset*.8
    if (score<best) { result=[a,b];best=score }
  }
  if (!result) throw new Error('这条街道没有可用的道路坐标')
  return result
}

export const roadHalf=[6,6,5.85,5,3.8,2.85,1.72,2.05,1.68]

// 街区与外围在同一坐标系裁切。道路向外多留一段供路肩和相交处衔接。
export function landWindow(data,x,z,limit=extent) {
  const streets=lines(data.roads,x,z,limit+20)
  for(const s of streets)s.half=roadHalf[s.rank]
  const water=data.lakes.map(rings=>rings.map(r=>localRing(r,x,z,limit)))
    .filter(r=>r[0].length>=3).map(r=>r.filter(a=>a.length>=3))
  const streams=lines(data.streams,x,z,limit+20)
  for(const s of streams)s.half=s.rank?19:4.6
  const wet=(a,b)=>water.some(([outer,...holes])=>inside(outer,a,b)&&!holes.some(r=>inside(r,a,b))) ||
    streams.some(s=>s.distance(a,b)<s.half)
  const plots=(data.plots||[]).map(([kind,r])=>[kind,localRing(r,x,z,limit)]).filter(([,r])=>r.length>=3)
  return {x,z,streets,water,streams,wet,plots}
}

export function neighbourhood(road,data,buildings,blocks,origin) {
  const [x,z]=origin || anchor(road)
  const area=landWindow(data,x,z)
  const {streets,wet}=area
  const selected=lines(road.paths.map(p=>[road.rank,p]),x,z)
    .sort((a,b)=>a.distance(0,0)-b.distance(0,0))
  // Label lines and transport lines have slightly different simplification.
  // Keep the transport width and avoid painting two copies of the road.
  for (const p of selected) {
    const mid=p.point(p.length/2)
    const match=streets.find(s=>s.distance(...mid)<4 && abs(s.u*p.u+s.v*p.v)>.94)
    if (match) match.active=true
    else {p.active=true;p.half=roadHalf[p.rank];streets.push(p)}
  }
  const sites=[]
  function add(ring,h,kind,index) {
    if(ring.length<3) return
    const cx=ring.reduce((sum,p)=>sum+p[0],0)/ring.length
    const cz=ring.reduce((sum,p)=>sum+p[1],0)/ring.length
    const area=ShapeUtils.area(ring.map(([a,b])=>new Vector2(a,b)))
    if(abs(area)<8||inside(ring,0,0)||wet(cx,cz))return
    // Clipping and source generalisation can yield a house across a lane.
    // Preserve the travelled centreline, especially through dense old streets.
    if(streets.some(s=>s.distance(cx,cz)<s.half ||
      ring.some(([a,b])=>s.distance(a,b)<min(s.half*.76,2.4))))return
    if(area<0)ring.reverse()
    sites.push({ring,h,kind,index,cx,cz,distance:hypot(cx,cz)})
  }
  for(const [i,[height,raw]] of buildings.entries()) add(localRing(raw,x,z),height||9,-1,i)
  const bin=new DataView(blocks)
  for(let i=0;i<bin.byteLength;i+=16) {
    const a=bin.getInt32(i,true)-x,b=bin.getInt32(i+4,true)-z
    if(abs(a)>410||abs(b)>410)continue
    const w=bin.getUint8(i+8)/2,d=bin.getUint8(i+9)/2,yaw=bin.getInt16(i+12,true)/10000
    const c=Math.cos(yaw),s=Math.sin(yaw)
    const pts=[[-w,-d],[w,-d],[w,d],[-w,d]].map(([u,v])=>[a+c*u-s*v,b+s*u+c*v])
    add(clipped(pts),bin.getUint8(i+10),bin.getUint8(i+11),bin.getUint16(i+14,true))
  }
  sites.sort((a,b)=>a.distance-b.distance)
  return {...area,selected,sites}
}
