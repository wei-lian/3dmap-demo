import { Box3, Triangle } from 'three'

// 所有景区的实心网格在根组局部坐标中烘焙。格子只存原三角形下标，
// 不用建筑外包框，留出桥洞、檐下、门洞和两层步道的净空。
const cell = 2, radius = .19, step = .46
const key = (x,z) => x*4096+z
const bin = x => Math.floor(x/cell)
const skip = /^(底座|水面|河水与波光|西小河与新河|乌篷船 · \d+)$/

export function walkGround(root) {
  const grid = new Map(), body = new Box3(), tri = new Triangle()
  const groundAt=root.userData.groundAt
  for (const mesh of root.children) {
    if (groundAt && mesh.name==='街坊地表') continue
    if (!mesh.isMesh || !mesh.visible || skip.test(mesh.name)) continue
    const {position, normal} = mesh.geometry.attributes
    const v = position.array, n = normal.array
    const buckets = new Map()
    for (let i=0;i<v.length;i+=9) {
      const min = Math.min(v[i+1],v[i+4],v[i+7]), max = Math.max(v[i+1],v[i+4],v[i+7])
      if (min>10 || max<.09) continue
      const ax = bin(Math.min(v[i],v[i+3],v[i+6])-radius)
      const bx = bin(Math.max(v[i],v[i+3],v[i+6])+radius)
      const az = bin(Math.min(v[i+2],v[i+5],v[i+8])-radius)
      const bz = bin(Math.max(v[i+2],v[i+5],v[i+8])+radius)
      for (let u=ax;u<=bx;u++) for (let w=az;w<=bz;w++) {
        const k=key(u,w)
        let group=buckets.get(k)
        if (!group) {
          group={v,floor:[],solid:[]}
          buckets.set(k,group)
          if (!grid.has(k)) grid.set(k,[])
          grid.get(k).push(group)
        }
        if (n[i+1]>.68 && min<8) group.floor.push(i)
        group.solid.push(i)
      }
    }
  }

  function support(groups,x,z,y) {
    const base=groundAt?.(x,z)
    let high=base>=y-.52 && base<=y+step ? base : -Infinity
    for (const {v,floor} of groups) for (const i of floor) {
      const ax=v[i], az=v[i+2], bx=v[i+3]-ax, bz=v[i+5]-az, cx=v[i+6]-ax, cz=v[i+8]-az
      const det=bx*cz-cx*bz
      if (Math.abs(det)<1e-8) continue
      const a=((x-ax)*cz-(z-az)*cx)/det
      if (a<-.00001 || a>1.00001) continue
      const b=((z-az)*bx-(x-ax)*bz)/det
      if (b<-.00001 || a+b>1.00001) continue
      const h=v[i+1]*(1-a-b)+a*v[i+4]+b*v[i+7]
      if (h>high && h<=y+step && h>=y-.52 && h>.09) high=h
    }
    return high
  }

  function stand(x,z,y) {
    const groups=grid.get(key(bin(x),bin(z))) || (groundAt && [])
    if (!groups) return
    // 过滤小于鞋底的板缝，保留窄纤道和逐级台阶。落差过大时止步。
    const samples=[support(groups,x,z,y),support(groups,x+.105,z,y),support(groups,x-.105,z,y),
      support(groups,x,z+.105,y),support(groups,x,z-.105,y),
      support(groups,x+.08,z+.08,y),support(groups,x+.08,z-.08,y),
      support(groups,x-.08,z+.08,y),support(groups,x-.08,z-.08,y)].sort((a,b)=>b-a)
    const h=samples[2]
    if (!Number.isFinite(h)) return
    body.min.set(x-radius,h+step+.002,z-radius)
    body.max.set(x+radius,h+1.78,z+radius)
    for (const {v,solid} of groups) for (const i of solid) {
      if (Math.max(v[i+1],v[i+4],v[i+7])<body.min.y || Math.min(v[i+1],v[i+4],v[i+7])>body.max.y ||
        Math.max(v[i],v[i+3],v[i+6])<body.min.x || Math.min(v[i],v[i+3],v[i+6])>body.max.x ||
        Math.max(v[i+2],v[i+5],v[i+8])<body.min.z || Math.min(v[i+2],v[i+5],v[i+8])>body.max.z) continue
      tri.a.fromArray(v,i)
      tri.b.fromArray(v,i+3)
      tri.c.fromArray(v,i+6)
      if (body.intersectsTriangle(tri)) return
    }
    return {x,y:h,z}
  }

  // 长帧拆分，沿墙分轴滑动。不能在一次刷新中跨越薄墙或跳下桥面。
  function advance(p,dx,dz) {
    const n=Math.ceil(Math.hypot(dx,dz)/.085)
    if (!n) return p
    const a=dx/n,b=dz/n
    for (let i=0;i<n;i++) {
      const next=stand(p.x+a,p.z+b,p.y) ||
        (Math.abs(a)>.0001 && stand(p.x+a,p.z,p.y)) ||
        (Math.abs(b)>.0001 && stand(p.x,p.z+b,p.y))
      if (!next) break
      p=next
    }
    return p
  }
  // 沿肩后相机支臂查询最近的实体表面，防止转身时镜头穿过檐柱。
  function clearance(x,y,z,dx,dy,dz) {
    const n=Math.ceil(Math.hypot(dx,dy,dz)/.13)
    for(let s=1;s<=n;s++){
      const a=x+dx*s/n,b=y+dy*s/n,c=z+dz*s/n
      const groups=grid.get(key(bin(a),bin(c)))
      if(!groups)continue
      body.min.set(a-.11,b-.11,c-.11)
      body.max.set(a+.11,b+.11,c+.11)
      for(const {v,solid} of groups)for(const i of solid){
        tri.a.fromArray(v,i);tri.b.fromArray(v,i+3);tri.c.fromArray(v,i+6)
        if(body.intersectsTriangle(tri))return (s-1)/n
      }
    }
    return 1
  }
  return {stand,advance,clearance}
}
