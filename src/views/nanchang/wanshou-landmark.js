import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Local metres, east = +x, south = +z. The origin is the OSM Wanshougong
// POI (115.883204, 28.677476). This is an illustrative courtyard, not a
// surveyed reconstruction of the temple. Surrounding named POIs are separate.
const ink = {
  stone: 0x9c9584, step: 0xb1a895, joint: 0x827c70, plaster: 0xd0bfa4,
  red: 0x863b29, wood: 0x663927, gold: 0xc49a53, dark: 0x342b24,
  tile: 0x43534e, edge: 0x354640, ridge: 0x59645a, glass: 0x65716a
}

function createParts() {
  const batches = new Map(), footprints = []
  const identity = new T.Matrix4()
  let frame = identity
  function add(geometry, color, matrix = identity) {
    if (geometry.index) {
      const old = geometry
      geometry = old.toNonIndexed()
      old.dispose()
    }
    for (const key of Object.keys(geometry.attributes)) {
      if (key !== 'position' && key !== 'normal') geometry.deleteAttribute(key)
    }
    if (!geometry.attributes.normal) geometry.computeVertexNormals()
    geometry.applyMatrix4(matrix).applyMatrix4(frame)
    if (!batches.has(color)) batches.set(color, [])
    batches.get(color).push(geometry)
  }
  function box(w,h,d,x,y,z,color, solid = false) {
    add(new T.BoxGeometry(w,h,d), color, new T.Matrix4().makeTranslation(x,y,z))
    if (solid) {
      const points = [[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]]
      footprints.push(points.map(([a,b]) => {
        const p = new T.Vector3(a,0,b).applyMatrix4(frame)
        return [p.x,p.z]
      }))
    }
  }
  function rod(a,b,r,color,segments=8) {
    const start = new T.Vector3(...a), end = new T.Vector3(...b)
    const direction = end.clone().sub(start)
    const length = direction.length()
    if (length < 1e-5) return
    const rotation = new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),direction.normalize())
    const matrix = new T.Matrix4().compose(start.add(end).multiplyScalar(.5),rotation,new T.Vector3(1,1,1))
    add(new T.CylinderGeometry(r,r,length,segments),color,matrix)
  }
  function inFrame(x,z,angle,fn) {
    const previous = frame
    frame = previous.clone().multiply(new T.Matrix4().makeRotationY(angle).setPosition(x,0,z))
    fn()
    frame = previous
  }
  // Four sloped tile surfaces with a curved eave and a raised ridge.
  function roof(w,d,y,rise) {
    const a=w/2, b=d/2, ridge=w*.23
    const corners=[[-a,-b],[a,-b],[a,b],[-a,b]]
    const ends=[[-ridge,0],[ridge,0],[ridge,0],[-ridge,0]]
    for (let side=0;side<4;side++) {
      const next=(side+1)%4, p=corners[side], q=corners[next], e=ends[side], f=ends[next]
      function at(u,t) {
        const ox=p[0]+(q[0]-p[0])*u, oz=p[1]+(q[1]-p[1])*u
        const ix=e[0]+(f[0]-e[0])*u, iz=e[1]+(f[1]-e[1])*u
        const up=.62*Math.pow(Math.abs(2*u-1),7)*Math.pow(1-t,2)
        return [ox+(ix-ox)*t,y+rise*Math.pow(t,1.45)+up,oz+(iz-oz)*t]
      }
      const positions=[], indices=[]
      for (let j=0;j<=5;j++) for (let i=0;i<=16;i++) positions.push(...at(i/16,j/5))
      for (let j=0;j<5;j++) for (let i=0;i<16;i++) {
        const k=j*17+i
        indices.push(k,k+17,k+1,k+1,k+17,k+18)
      }
      const surface=new T.BufferGeometry()
      surface.setAttribute('position',new T.Float32BufferAttribute(positions,3))
      surface.setIndex(indices); surface.computeVertexNormals(); add(surface,ink.tile)
      // Eave boards and rows of raised tiles follow the curved roof surface.
      for (let i=0;i<16;i++) rod(at(i/16,0),at((i+1)/16,0),.09,ink.edge)
      const rows=Math.max(3,Math.round(Math.hypot(q[0]-p[0],q[1]-p[1])/.46))
      for (let i=1;i<rows;i++) for (let j=0;j<3;j++) {
        const start=at(i/rows,j/3), end=at(i/rows,(j+1)/3)
        start[1]+=.045; end[1]+=.045
        rod(start,end,.042,ink.ridge,6)
      }
      for (let j=0;j<4;j++) rod(at(0,j/4),at(0,(j+1)/4),.105,ink.edge)
    }
    rod([-ridge,y+rise+.1,0],[ridge,y+rise+.1,0],.15,ink.ridge)
    for (const side of [-1,1]) rod([side*ridge,y+rise+.1,0],[side*(ridge+.45),y+rise+.48,0],.13,ink.ridge)
  }
  function hall(w,d) {
    box(w+1,.34,d+1,0,.17,0,ink.stone)
    box(w+.55,.18,d+.55,0,.43,0,ink.step)
    // Plastered side and back walls enclose a timber-fronted hall.
    box(w-.8,3.8,.32,0,2.42,-d/2+.35,ink.plaster,true)
    for (const side of [-1,1]) box(.32,3.8,d-.65,side*(w/2-.42),2.42,0,ink.plaster,true)
    box(w-.9,3.4,.20,0,2.24,d/2-.75,ink.wood,true)
    const bays=Math.max(3,Math.round(w/2.6))
    for (let i=0;i<=bays;i++) {
      const x=-(w-.7)/2+(w-.7)*i/bays
      rod([x,.52,d/2-.14],[x,4.35,d/2-.14],.15,ink.red,10)
      box(.43,.2,.43,x,.61,d/2-.14,ink.stone)
      if (i<bays) {
        const mid=x+(w-.7)/bays/2, width=(w-.7)/bays-.4
        box(width,2.55,.09,mid,2.05,d/2-.60,ink.dark)
        for (let k=1;k<5;k++) box(.055,2.5,.11,mid-width/2+width*k/5,2.05,d/2-.54,ink.red)
        for (const y of [1.12,2.72,3.12]) box(width,.065,.11,mid,y,d/2-.53,ink.red)
      }
    }
    box(w,.32,.42,0,4.27,d/2-.15,ink.red)
    roof(w+1.6,d+1.7,4.45,2.65)
  }
  // A compact central hall and two side halls, with an open south gate.
  inFrame(0,-9,0,()=>hall(15,9))
  inFrame(-13,1,Math.PI/2,()=>hall(12,3.9))
  inFrame(13,1,-Math.PI/2,()=>hall(12,3.9))
  inFrame(0,13,0,()=>{
    box(12,.24,5.2,0,.12,0,ink.stone)
    for (const x of [-5,-2.3,2.3,5]) for (const z of [-1.5,1.5]) {
      box(.58,.35,.58,x,.4,z,ink.step,true)
      rod([x,.54,z],[x,4.15,z],.18,ink.red,12)
    }
    box(11,.38,.45,0,3.98,1.5,ink.red)
    box(11,.38,.45,0,3.98,-1.5,ink.red)
    box(3.1,.92,.17,0,3.42,1.78,ink.gold)
    box(2.82,.68,.18,0,3.42,1.88,ink.dark)
    roof(13.2,6.5,4.2,2.15)
  })
  // Narrow paving joints stay below the building thresholds.
  for (let z=-3;z<=10;z+=1.6) box(19,.012,.025,0,.018,z,ink.joint)
  for (let x=-9;x<=9;x+=2.1) box(.024,.012,14,x,.018,3.5,ink.joint)
  return { batches, footprints }
}

export function createWanshougong() {
  const root = new T.Group()
  root.name = '万寿宫示意院落'
  const { batches, footprints } = createParts()
  for (const [color, parts] of batches) {
    const geometry = mergeGeometries(parts)
    parts.forEach(part=>part.dispose())
    root.add(new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness:.86,side:T.DoubleSide})))
  }
  // A legible entrance plaque, generated locally without external images.
  if (typeof document !== 'undefined') {
    const canvas=document.createElement('canvas')
    canvas.width=512; canvas.height=128
    const ctx=canvas.getContext('2d')
    if (ctx) {
      ctx.fillStyle='#30271b'; ctx.fillRect(0,0,512,128)
      ctx.strokeStyle='#bd9650'; ctx.lineWidth=5; ctx.strokeRect(8,8,496,112)
      ctx.fillStyle='#dfbc74'; ctx.font='bold 75px serif'; ctx.textAlign='center'; ctx.textBaseline='middle'
      ctx.fillText('万寿宫',256,65)
      const texture=new T.CanvasTexture(canvas); texture.colorSpace=T.SRGBColorSpace
      const plaque=new T.Mesh(new T.PlaneGeometry(2.7,.62),new T.MeshStandardMaterial({map:texture,roughness:.8}))
      plaque.position.set(0,3.42,14.99); root.add(plaque)
    }
  }
  root.userData.units='metres'
  root.userData.groundFootprints=footprints
  root.userData.precision='公开地图标注附近的展示级院落，建筑形制及入口位置为推定，未测绘。'
  root.userData.reference='OpenStreetMap via OpenFreeMap z14, POI 万寿宫'
  return root
}

// These are viewing positions for the illustrative model, in local metres.
export const wanshougongStops = [
  { name:'万寿宫山门', dx:0, dz:20, targetDx:0, targetDz:13, targetHeight:3.5 },
  { name:'万寿宫正殿', dx:0, dz:2, targetDx:0, targetDz:-9, targetHeight:4 },
  { name:'院落西廊', dx:-8, dz:4, targetDx:-13, targetDz:1, targetHeight:3 },
  { name:'院落东廊', dx:8, dz:4, targetDx:13, targetDz:1, targetHeight:3 }
]
