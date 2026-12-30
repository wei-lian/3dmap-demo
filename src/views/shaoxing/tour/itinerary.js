import { MathUtils, Vector2, Vector3 } from 'three'

const clamp = MathUtils.clamp
const smooth = t => t*t*(3-2*t)
const mix = (a,b,t) => a+(b-a)*t
const vec = a => new Vector3(...a)
const horizontal = a => new Vector2(a[0],a[2])
const ease = (t, edge = .12) => {
  const at = Math.min(t,1-t)
  const f = (at < edge ? at*at/(2*edge) : at-edge/2)/(1-edge)
  return t < .5 ? f : 1-f
}

function lowerBound(rows, value, field) {
  let lo = 0, hi = rows.length-1
  while (lo < hi) {
    const mid = Math.floor((lo+hi)/2)
    if (rows[mid][field] < value) lo = mid+1
    else hi = mid
  }
  return Math.max(1,lo)
}

// 用两段车道的切点和一条二次曲线过弯。按弧长双向约束加减速，
// 再由时间查表，切换帧率、拖进度、暂停恢复都使用同一个位置。
export function drivingPath(node) {
  const a = horizontal(node.position), b = horizontal(node.endPosition), c = new Vector2(...node.corner)
  const r = Math.min(node.turnRadius,c.distanceTo(a)*.8,c.distanceTo(b)*.8)
  const start = c.clone().lerp(a,r/c.distanceTo(a)), end = c.clone().lerp(b,r/c.distanceTo(b))
  const rows = [{ p:a, d:0, v:node.speed, time:0 }]
  function sample(length, at, speed) {
    const parts = Math.max(2, Math.ceil(length * 3))
    for (let i=1;i<=parts;i++) {
      const prev = rows.at(-1), p = at(i/parts), ds = p.distanceTo(prev.p)
      rows.push({ p, d:prev.d+ds, v:Math.min(speed,Math.sqrt(prev.v**2 + 2*node.braking*ds)) })
    }
  }
  const turnAt = a.distanceTo(start)
  sample(turnAt,t=>a.clone().lerp(start,t),node.speed)
  rows.at(-1).v = Math.min(node.speed,node.turnSpeed)
  sample(2*r,t=>start.clone().lerp(c,t).lerp(c.clone().lerp(end,t),t),node.turnSpeed)
  const exitAt = rows.at(-1).d
  sample(end.distanceTo(b),t=>end.clone().lerp(b,t),node.speed)
  const length = rows.at(-1).d
  rows.at(-1).v = 0
  for (let i=rows.length-2;i>=0;i--) {
    const row = rows[i], next = rows[i+1]
    row.v = Math.min(row.v,Math.sqrt(next.v**2 + 2*node.braking*(next.d-row.d)))
  }
  for (let i=1;i<rows.length;i++) {
    const row = rows[i], prev = rows[i-1]
    row.time = prev.time + 2*(row.d-prev.d)/(row.v+prev.v)
  }
  const duration = Math.max(node.duration, rows.at(-1).time)
  const scale = rows.at(-1).time/duration
  function point(d) {
    const i = lowerBound(rows,d,'d'), p = rows[i-1], q = rows[i]
    return p.p.clone().lerp(q.p,(d-p.d)/(q.d-p.d))
  }
  function at(seconds) {
    const time = clamp(seconds,0,duration)*scale
    const i = lowerBound(rows,time,'time'), p = rows[i-1], q = rows[i]
    const u = (time-p.time)/(q.time-p.time), v = mix(p.v,q.v,u)
    const d = Math.min(length,p.d + (v+p.v)*.5*(time-p.time))
    const pos = point(d), tangent = point(d+7.4).sub(point(d-2.6)).normalize()
    const position = new Vector3(pos.x,mix(node.position[1],node.endPosition[1],d/length),pos.y)
    const target = new Vector3(pos.x+tangent.x*26, node.target[1],pos.y+tangent.y*26)
    const stop = smooth(clamp((seconds-duration+.65)/Math.min(1.92,node.hold+.65),0,1))
    // 按方位角转头，注视点远近的变化不会让镜头突然甩向街对面。
    const final=vec(node.endTarget).sub(position)
    const heading=Math.atan2(tangent.x,-tangent.y)
    const delta=Math.atan2(final.x,-final.z)-heading
    const yaw=heading+Math.atan2(Math.sin(delta),Math.cos(delta))*stop
    const reach=mix(26,Math.hypot(final.x,final.z),stop)
    target.set(position.x+Math.sin(yaw)*reach,mix(node.target[1],node.endTarget[1],stop),position.z-Math.cos(yaw)*reach)
    return { position,target,meters:d,speed:v*scale,remaining:length-d,turn:turnAt-d,
      heading,roadIndex:d<exitAt?0:1,stop }
  }
  const rightTurn=c.clone().sub(a).cross(b.clone().sub(c))>=0
  return { duration, length, at, turnAt, exitAt, rightTurn, points:rows.filter((_,i)=>i%5===0).map(r=>r.p.toArray()).concat([b.toArray()]) }
}

export function itinerary(script) {
  let total = 0
  const origins = new Map()
  const nodes = script.playlist.map((node,index)=>{
    const route = node.cameraType === 'drive' ? drivingPath(node) : null
    const length = horizontal(node.position).distanceTo(horizontal(node.endPosition))
    const duration = route?.duration ?? Math.max(node.duration,node.speed ? length/node.speed : 0)
    const start = total
    if (!origins.has(node.frame)) origins.set(node.frame,start)
    total += duration + node.hold
    // 岸边、船只等场景动画只用所在坐标系的相对时刻。加播专题不影响过桥时机。
    return { ...node,start,frameOffset:start-origins.get(node.frame),end:total,index,route,duration,length:route?.length || length }
  })
  const cues=nodes.flatMap(n=>n.narration.map(c=>n.start+c.at))
  function advance(time,dt,voice) {
    // 偶尔一帧耗时较久，自动放映先落到被跨过的分句起点。主动拖动仍精确定位。
    if(voice&&dt>.09) {
      const start=cues.find(t=>t>time && t+.09<time+dt)
      if(start!=null)return start+1e-6
    }
    return time+dt
  }
  function locate(time) {
    const node = nodes.find(n=>n.end>time) || nodes.at(-1)
    const elapsed = clamp(time-node.start,0,node.end-node.start)
    const index = node.narration.findLastIndex(c=>c.at<=elapsed)
    const cue = node.narration[index]
    return { node,elapsed,progress:Math.min(1,elapsed/node.duration),cue,
      key:cue ? node.id+'-'+index : '', offset:cue ? elapsed-cue.at : 0 }
  }
  return { total,nodes,locate,advance,find:id=>nodes.find(n=>n.id===id) }
}

// 台阶取自碰撞网格。沿足迹每 8 cm 探测一次，平均相邻踏步以平滑视线。
export function walkingProfile(node, ground) {
  const a = horizontal(node.position), b = horizontal(node.endPosition)
  const samples = Math.max(2,Math.ceil(a.distanceTo(b)/.08))
  const heights = []
  let y = node.position[1]-1.63
  for (let i=0;i<=samples;i++) {
    const point = a.clone().lerp(b,i/samples)
    const foot = ground.stand(point.x,point.y,y)
    if (!foot) throw new Error(node.name+' 步行路径受阻 · '+Math.round(100*i/samples)+'%')
    heights.push(foot.y)
    y = foot.y
  }
  const filtered = heights.map((_,i)=>{
    const local = heights.slice(Math.max(0,i-5),i+6)
    return local.reduce((sum,x)=>sum+x,0)/local.length
  })
  return t => {
    const f = t*samples, i = Math.floor(f)
    return mix(filtered[i],filtered[Math.min(i+1,samples)],f-i)
  }
}

export function poseAt(state, groundProfile) {
  const { node:n,progress:t,elapsed } = state
  if (n.route) {
    const drive=n.route.at(elapsed)
    return { ...drive,fov:n.fov-16*drive.stop }
  }
  const a = vec(n.position), b = vec(n.endPosition), from = vec(n.target), to = vec(n.endTarget)
  const u = smooth(t), target = from.clone().lerp(to,u)
  let position = a.clone().lerp(b,u), meters = n.length*u, fov = n.fov
  if (n.transition === 'zoom') {
    const r0 = a.distanceTo(from), r1 = b.distanceTo(to)
    const dir = a.sub(from).normalize().lerp(b.sub(to).normalize(),u).normalize()
    // 地理目标的横移放在高空完成，落地时视线锁定到街区。
    const high = 1 - (1-u)**3
    target.copy(from).lerp(to,r0>r1 ? high : u**3)
    position = target.clone().addScaledVector(dir,r0*(r1/r0)**u)
  } else if (n.transition === 'dive') {
    position = a.lerp(b,1-(1-u)**1.75)
    target.lerp(to,1-(1-u)**2.4)
    fov -= 17*(1-u)
  } else if (n.cameraType === 'walk') {
    const f = ease(t)
    position = a.lerp(b,f)
    meters = n.length*f
    const gait = Math.min(1,Math.min(t,1-t)*10)
    if (groundProfile) position.y = groundProfile(f)+1.63
    position.y += .022*Math.sin(meters*8.5)*gait
    if (n.ground) {
      const ahead = Math.min(1,f+3.1/n.length)
      target.set(position.x+1.6,groundProfile(ahead)+1.52,position.z-8)
      target.lerp(to,smooth(clamp((t-.78)/.22,0,1)))
    }
  }
  return { position,target,meters,fov }
}

export function timeLabel(seconds) {
  const pad = n => String(Math.floor(n)).padStart(2,'0')
  return pad(seconds/60)+':'+pad(seconds%60)
}
