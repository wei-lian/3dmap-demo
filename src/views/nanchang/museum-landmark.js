import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// OSM way 874772789 is the outline of the building inside museum site
// 971091001. Coordinates below are WGS84, ordered around the exterior.
// They are projected with the same factors as places.js. The local origin is
// the site reference point, not the centre of the building's bounding box.
const centre = [115.8769495, 28.7092504]
const outlineWgs84 = [
  [115.8761367, 28.7090705], [115.8766656, 28.7100127],
  [115.8777117, 28.7095611], [115.8775465, 28.7092669],
  [115.8773509, 28.7089184], [115.8771827, 28.7086188],
  [115.8771017, 28.7086538], [115.8764908, 28.7089176]
]
const theta = 26.3 * Math.PI / 180
const yaw = Math.PI / 2 - theta
const c = Math.cos(yaw), s = Math.sin(yaw)
const project = ([lon, lat]) => [(lon-centre[0])*96700, (centre[1]-lat)*110850]
const toLocal = ([x,z]) => [c*x-s*z, s*x+c*z]
const toWorld = ([x,z]) => [c*x+s*z, -s*x+c*z]
const outline = outlineWgs84.map(project).map(toLocal)

// World frame is east/south in metres. Exported for road masks and collisions.
export const jiangxiMuseumFootprint = outlineWgs84.map(project)

const ink = {
  base: 0x97978c, stone: 0xc1b8a5, pale: 0xd0c8b6, joint: 0x9d9484,
  bronze: 0x9d7955, screen: 0xb09670, recess: 0x3b4544,
  glass: 0x39565b, frame: 0x76684e, roof: 0x72756d, dark: 0x283a3e
}

function scaledOutline(scale) {
  const mid = outline.reduce(([x,z],[a,b]) => [x+a/outline.length,z+b/outline.length], [0,0])
  return outline.map(([x,z]) => [mid[0]+(x-mid[0])*scale,mid[1]+(z-mid[1])*scale])
}

function buildParts() {
  const batches = new Map()
  function add(geometry, color, matrix) {
    if (geometry.index) {
      const indexed = geometry
      geometry = indexed.toNonIndexed()
      indexed.dispose()
    }
    // All pieces share position and normal attributes for a single draw per colour.
    for (const key of Object.keys(geometry.attributes)) {
      if (key !== 'position' && key !== 'normal') geometry.deleteAttribute(key)
    }
    if (!geometry.attributes.normal) geometry.computeVertexNormals()
    if (matrix) geometry.applyMatrix4(matrix)
    geometry.applyMatrix4(new T.Matrix4().makeRotationY(yaw))
    if (!batches.has(color)) batches.set(color, [])
    batches.get(color).push(geometry)
  }
  function box(w,h,d,x,y,z,color,angle=0) {
    const m = new T.Matrix4().makeRotationY(angle).setPosition(x,y,z)
    add(new T.BoxGeometry(w,h,d),color,m)
  }
  function slab(ring,bottom,height,color) {
    // Shape coordinates are x,-z. Rotation puts the extrusion on the Y axis.
    const shape = new T.Shape()
    ring.forEach(([x,z],i) => i ? shape.lineTo(x,-z) : shape.moveTo(x,-z))
    shape.closePath()
    const geometry = new T.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false,steps:1})
    const m = new T.Matrix4().makeRotationX(-Math.PI/2).setPosition(0,bottom,0)
    add(geometry,color,m)
  }

  // A continuous stone plinth, recessed glazed ground floor and projecting
  // square exhibition volume follow the OSM outline. Floor heights are inferred.
  slab(scaledOutline(1.015),0,.68,ink.base)
  slab(scaledOutline(.955),.68,5.7,ink.glass)
  slab(outline,6.12,.55,ink.bronze)
  slab(outline,6.67,24.7,ink.stone)
  slab(scaledOutline(1.012),31.37,.58,ink.pale)
  slab(scaledOutline(.99),31.95,.24,ink.roof)
  // Set-back rooftop service volumes and a low parapet.
  slab(scaledOutline(.65),32.19,2.9,ink.stone)
  slab(scaledOutline(.67),35.09,.32,ink.pale)

  // Each facade follows the actual polygon, including the angled corners.
  const area = outline.reduce((a,p,i) => {
    const q = outline[(i+1)%outline.length]
    return a+p[0]*q[1]-q[0]*p[1]
  },0)
  const sign = area > 0 ? 1 : -1
  for (let i=0;i<outline.length;i++) {
    const [ax,az] = outline[i], [bx,bz] = outline[(i+1)%outline.length]
    const length = Math.hypot(bx-ax,bz-az)
    if (length < 1) continue
    const ux=(bx-ax)/length, uz=(bz-az)/length
    const nx=sign*uz, nz=-sign*ux
    const angle=Math.atan2(-uz,ux)
    function panel(t,y,out,w,h,d,color) {
      box(w,h,d,ax+ux*t+nx*out,y,az+uz*t+nz*out,color,angle)
    }
    // Narrow horizontal stone courses and dark window slots, screened by
    // bronze-toned vertical fins. The small joints remain visible on approach.
    for (const y of [6.7,11.55,16.5,21.45,26.4,31.15])
      panel(length/2,y,.09,length+.10,.22,.25,ink.pale)
    const count=Math.max(1,Math.floor(length/4.8)), pitch=length/count
    for (let j=0;j<count;j++) {
      const t=(j+.5)*pitch
      for (let floor=0;floor<5;floor++) {
        const y=9.08+floor*4.92
        panel(t,y,.07,pitch*.76,3.58,.18,ink.recess)
        panel(t,y,.18,pitch*.62,3.22,.10,ink.glass)
        panel(t,y,.27,.11,3.24,.15,ink.frame)
        panel(t,y-.5,.26,pitch*.64,.09,.14,ink.frame)
      }
      // Projecting fins frame the recessed glazing on every storey.
      panel(j*pitch,18.95,.22,.22,24.3,.54,ink.screen)
    }
    panel(length/2,32.27,-.07,length,.38,.36,ink.pale)
  }

  // Front faces the river-side road. A shallow canopy and four solid treads
  // lead to the glazed lobby. The portal position is illustrative.
  box(23,.3,5.3,4,5.78,51.2,ink.bronze)
  box(22.5,.14,5.1,4,5.99,51.2,ink.pale)
  box(19.8,4.55,.18,4,3.05,49.0,ink.dark)
  for (let j=-4;j<=4;j++) {
    box(.16,4.55,.27,4+j*2.35,3.05,49.2,ink.frame)
  }
  for (const x of [-6.5,14.5]) {
    box(.55,5.2,.55,x,3.15,53.1,ink.bronze)
    box(.8,.24,.8,x,.87,53.1,ink.base)
  }
  for (let i=0;i<4;i++) {
    const h=(i+1)*.17
    box(23-i*.35,h,1.6,4,h/2,56.6-i*1.12,ink.base)
  }
  return batches
}

export function createJiangxiMuseum() {
  const root = new T.Group()
  root.name = '江西省博物馆新馆'
  for (const [color, parts] of buildParts()) {
    const geometry=mergeGeometries(parts)
    parts.forEach(part=>part.dispose())
    const glass=color===ink.glass||color===ink.dark
    const material=new T.MeshStandardMaterial({color,roughness:glass ? .4 : .8,metalness:glass ? .25 : .05})
    root.add(new T.Mesh(geometry,material))
  }
  root.userData.units='metres'
  // Collision follows the footprint rather than the bounds of merged materials.
  root.userData.groundFootprints=[scaledOutline(1.015).map(toWorld),
    [[-7.5,55.8],[15.5,55.8],[15.5,57.4],[-7.5,57.4]].map(toWorld)]
  root.userData.detailSource='江西省博物馆官网与 OpenStreetMap 建筑轮廓'
  root.userData.referenceUrl='https://www.jxmuseum.cn/'
  root.userData.osmReferenceUrl='https://www.openstreetmap.org/way/874772789'
  root.userData.referenceNotes='方盒原型、六层、总建筑面积约8.6万平方米。轮廓取 OSM，立面、入口、楼高和材料为展示估算。'
  root.userData.precision='展示级，待测绘控制点校准'
  return root
}

function stop(name, x,z, tx,tz, targetHeight) {
  const [dx,dz]=toWorld([x,z]), [targetDx,targetDz]=toWorld([tx,tz])
  return {name,dx,dz,targetDx,targetDz,targetHeight}
}

// Ground-level viewing locations outside the projected building footprint.
export const jiangxiMuseumStops = [
  stop('新馆入口门厅',4,62,4,49,3.7),
  stop('入口雨棚侧面',-12,59,14.5,53.1,5.8),
  stop('新馆南侧立面',-59,42,-49,42,18),
  stop('新馆北侧立面',72,-29,61,-29,18),
  stop('新馆西侧展厅',5,-72,5,-61,22)
]
