import * as T from 'three'
import { canopy, leaves } from './landscape-textures.js'
import { roadWidth } from './campus-data.js'
import { gateBounds } from './site-plan.js'
import { siteClearance, entryPlanting } from './nanshan/grounds.js'
import { segmentDistance } from './nanshan/neighborhood.js'
import { inGarden } from './nanshan/garden.js'

// 以实际铺装边界和建筑外轮廓限制山体和树阵，给路口、看台和入口台阶留出空间。
function plantingArea(campus) {
  const roads = campus.streets.map(([[x, z], [u, v]]) => new T.Line3(
    new T.Vector3(x, 0, z), new T.Vector3(u, 0, v)
  ))
  const blocks = campus.buildings.map(b => [b.x, b.center + 7, b.w + 10, b.d + 26])
  blocks.push(...campus.extras, campus.track)
  if (campus.courts) blocks.push(campus.courts)
  blocks.push(gateBounds(campus))
  const point = new T.Vector3(), nearest = new T.Vector3()
  const clear=campus.wings && siteClearance(campus)
  function clearance(x, z) {
    point.set(x, 0, z)
    if (clear) {
      let allowed=clear(x,z)
      for (const [i,road] of roads.entries()) {
        road.closestPointToPoint(point,true,nearest)
        const w=campus.roadInfo[i].width
        allowed=Math.min(allowed,nearest.distanceTo(point)-w/2-(w<4?1:3.8))
      }
      return allowed
    }
    let dist = Infinity
    for (const road of roads) {
      road.closestPointToPoint(point, true, nearest)
      dist = Math.min(dist, nearest.distanceToSquared(point))
    }
    dist = Math.sqrt(dist) - roadWidth / 2 - 3
    for (const [cx, cz, w, d] of blocks) {
      dist = Math.min(dist, Math.max(Math.abs(x - cx) - w / 2, Math.abs(z - cz) - d / 2))
    }
    return dist
  }
  return clearance
}

// 同一条高程网格用于山坡绘制和树根定位。网格外圈沉入地面，避免从侧面看到矩形悬边。
function terrain(scene, campus, clearance, grass) {
  const patches = []
  const boundary=campus.wings&&campus.boundary
  for (const [cx, cz, w, d, height] of campus.hills) {
    const cols = Math.ceil(w / 4), rows = Math.ceil(d / 4)
    const geometry = new T.PlaneGeometry(w * 2, d * 2, cols, rows)
    geometry.rotateX(-Math.PI / 2)
    const p = geometry.attributes.position
    const base = new T.Color('#619777'), high = new T.Color('#91b866'), colors = []
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i)
      geometry.attributes.uv.setXY(i, x + cx, -z - cz)
      const a = x / w, b = z / d
      const ridge = .91 + .1 * Math.sin(a * 6 + b * 3) + .12 * Math.cos(b * 8)
      const rim = campus.wings && !inPolygon(campus.boundary,x+cx,z+cz)?0:Math.max(0, 1 - a * a - b * b)
      let fade = rim ? T.MathUtils.smoothstep(clearance(x + cx, z + cz), 4, 42) : 0
      if(boundary && fade>0){
        const pt=[x+cx,z+cz]
        let setback=Infinity
        for(let j=0;j<boundary.length;j++)setback=Math.min(setback,segmentDistance(pt,boundary[j],boundary[(j+1)%boundary.length]))
        fade*=T.MathUtils.smoothstep(setback,1,42)
      }
      // Only bury the outer grid. Keep the height field and planting seed on land unchanged.
      const skirt = rim === 0 ? (campus.wings?2.48:.9) : 0
      const y = height * ridge * rim ** 2 * fade - 1.5 - skirt + (campus.turf||0)
      p.setY(i, y)
      const tint = base.clone().lerp(high, Math.max(0, y / height))
      tint.multiplyScalar(.93 + .07 * Math.sin(.089 * x + .054 * z))
      colors.push(tint.r, tint.g, tint.b)
    }
    geometry.computeVertexNormals()
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    const hill = new T.Mesh(geometry, new T.MeshLambertMaterial({ vertexColors: true, map: grass }))
    hill.position.set(cx, 0, cz)
    hill.name = '山坡'
    scene.add(hill)
    // 双三角形插值，与 PlaneGeometry 的对角线方向保持一致。
    patches.push((x, z) => {
      const u = ((x - cx) / w + 1) * cols / 2, v = ((z - cz) / d + 1) * rows / 2
      if (u < 0 || u >= cols || v < 0 || v >= rows) return -1.5
      const j = Math.floor(v) * (cols + 1) + Math.floor(u)
      const fx = u % 1, fz = v % 1
      const right = p.getY(j + 1), lower = p.getY(j + cols + 1)
      return fx + fz <= 1
        ? p.getY(j) * (1 - fx - fz) + right * fx + lower * fz
        : p.getY(j + cols + 2) * (fx + fz - 1) + right * (1 - fz) + lower * (1 - fx)
    })
  }
  return (x, z) => {
    let y = inPolygon(campus.boundary, x, z) ? campus.turf||0 : -1
    for (const sample of patches) y = Math.max(y, sample(x, z))
    return y
  }
}

// 判定树根是否位于陆地。
function inPolygon(outline, x, z) {
  let inside = false
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [a, b] = outline[i], [c, d] = outline[j]
    if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) inside = !inside
  }
  return inside
}

// 树干、阔叶、针叶分别实例化，地表阴影共用一个网格，绘制批次与树木数量无关。
export function plantCampus(scene, campus, random, grass = null, kit, props = [], trees = []) {
  const clearance = plantingArea(campus)
  const groundY = terrain(scene, campus, clearance, grass)
  const trunk = [], foliage = [], needles = []
  const pose = new T.Object3D(), up = new T.Vector3(0, 1, 0)
  function add(target, point, w, h, d, color, axis) {
    pose.position.copy(point)
    pose.scale.set(w, h, d)
    if (axis) pose.quaternion.setFromUnitVectors(up, axis)
    else pose.rotation.set(0, random() * Math.PI * 2, 0)
    pose.updateMatrix()
    target.push([pose.matrix.clone(), color])
  }
  function branch(a, b, radius, bark) {
    const axis = b.clone().sub(a)
    add(trunk, a.clone().lerp(b, .5), radius, axis.length(), radius, bark, axis.normalize())
  }
  function tree(x, z, h, woodland, entrance=false) {
    const y = groundY(x, z)
    if (y < 0 || clearance(x, z) < h * .25 || campus.water.some(poly => inPolygon(poly, x, z))) return
    if (real && inGarden(x,z,h*.19))return
    if (trees.some(t => (x - t.x) ** 2 + (z - t.z) ** 2 < ((t.h + h) * .29) ** 2)) return
    if (props.some(p => (x-p.x)**2 + (z-p.z)**2 < (p.radius + 2.5)**2)) return
    const specimen = { x, y, z, h, woodland }
    if(real&&woodland)specimen.spread=T.MathUtils.clamp(clearance(x,z)/(h*.39),1,1.32)
    trees.push(specimen)
    if (kit) {
      const choice = random()
      const name = real ? (choice < (woodland ? .94 : .78)?'grove':
        choice<.81?'cedar':choice<.85?'ginkgo':'camphor')
        : woodland && choice < .49 ? 'grove' : choice < (woodland ? .71 : .15) ? 'cedar'
        : choice > (woodland ? .94 : .74) ? 'ginkgo' : 'camphor'
      Object.assign(specimen, {name:entrance?'camphor':name, angle: random()*Math.PI*2, tint: .8+.31*random()})
      return
    }
    const point = (a, b, c) => new T.Vector3(x + a * h, y + b * h, z + c * h)
    const bark = new T.Color('#806249').multiplyScalar(.73 + random() * .46)
    const axis = (random() - .5) * .12
    const pine = random() < (woodland ? .43 : .17)
    const tint = new T.Color().setHSL((pine ? .347 : .242) + random() * .07, .38 + random() * .18, .28 + random() * .2)
    branch(point(0, -.07, 0), point(axis, .76, 0), h * .036, bark)
    if (pine) {
      for (let i = 0; i < 4; i++) {
        const width = .25 - i * .046
        add(needles, point(axis, .415 + i * .151, 0), h * width, h * .211, h * width, tint.clone().multiplyScalar(.71 + .17 * i))
      }
      return
    }
    const radius = .21 + random() * .09
    const start = random() * Math.PI * 2
    for (let i = 0; i < 5; i++) {
      const a = start + i * 2.4, offset = radius * (.52 + random() * .4)
      const end = point(axis + Math.cos(a) * offset, .57 + i * .052, Math.sin(a) * offset)
      branch(point(axis * .5, .31 + .04 * i, 0), end, h * .021, bark)
      const r = h * radius * (.53 + random() * .28)
      add(foliage, end, r, r * (.89 + random() * .45), r * .91, tint.clone().multiplyScalar(.68 + .15 * i))
    }
    add(foliage, point(axis, .819, 0), h * radius * .9, h * .199, h * radius * .86, tint.clone().multiplyScalar(1.27))
  }
  const real=!!campus.wings
  if (real) entryPlanting((x,z,h)=>tree(x,z,h,false,true))
  for (const [cx, cz, w, d] of campus.hills) {
    for (let i = 0; i < Math.min(w * d / (real?74:169), real?450:255); i++) {
      const a = random() * 2 - 1, b = random() * 2 - 1
      if (a * a + b * b < .93) tree(cx + w * a, cz + d * b, real?8.6+random()*8.4:20 + random() * 21, true)
    }
  }
  for (const [index,[[x, z], [u, v]]] of campus.streets.entries()) {
    const len = Math.hypot(u - x, v - z), dx = (u - x) / len, dz = (v - z) / len
    for (const side of [-1, 1]) {
      for (let t = real?6:38; t < len - (real?3:13); t += real?8.2:32) {
        if (random() < (real ? .085 : .32)) continue
        const offset = (real?campus.roadInfo[index].width/2+6.3+random()*1.2:19.5 + random() * 3) * side
        tree(x + dx * t - dz * offset, z + dz * t + dx * offset, real?6.6+random()*4.4:17 + random() * 9, false)
      }
    }
  }
  if (real) {
    // 乔木沿湖岸、宿舍间和教学区内院散植，避开建筑、步道和水面。
    for(let i=0;i<960;i++) tree(299+random()*625,53+random()*720,5+random()*6,false)
  }
  function batch(name, parts, geometry, map = null) {
    const material = new T.MeshLambertMaterial({
      map, vertexColors: !!map, alphaTest: map ? .38 : 0, alphaToCoverage: !!map
    })
    const mesh = new T.InstancedMesh(geometry, material, parts.length)
    parts.forEach(([matrix, color], i) => { mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, color) })
    mesh.name = name
    scene.add(mesh)
  }
  if (kit) kit.trees(scene, trees)
  else {
    batch('树干与分枝', trunk, new T.CylinderGeometry(.46, 1, 1, 7, 1, true))
    batch('阔叶树冠', foliage, canopy(false), leaves(false))
    batch('针叶树冠', needles, canopy(true), leaves(true))
  }
  const positions = [], colors = [], indices = []
  for (const { x, z, h } of trees) {
    const first = positions.length / 3
    positions.push(x, groundY(x, z) + .14, z)
    colors.push(1, 1, 1, .6)
    for (let j = 1; j <= 3; j++) {
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6
        const px = x + j * h * (.15 * Math.cos(a) + .042)
        const pz = z + j * h * (.127 * Math.sin(a) - .033)
        positions.push(px, groundY(px, pz) + .14, pz)
        colors.push(1, 1, 1, [.38, .26, 0][j - 1])
        const start = first + 1 + (j - 1) * 12
        const l = start + i, r = start + (i + 1) % 12
        if (j === 1) indices.push(first, r, l)
        else indices.push(l - 12, r - 12, l, r - 12, r, l)
      }
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
  geometry.setIndex(indices)
  const shade = new T.Mesh(geometry, new T.MeshBasicMaterial({
    color: '#142c29', transparent: true, depthWrite: false, vertexColors: true
  }))
  shade.name = '树荫'
  scene.add(shade)
  return groundY
}

// 由中心到边缘减淡的贴地阴影，不需要开启实时阴影贴图。
function shadowGeometry() {
  const mesh = new T.CircleGeometry(1, 18)
  mesh.rotateX(-Math.PI / 2)
  const color = []
  for (let i = 0; i < mesh.attributes.position.count; i++) color.push(1, 1, 1, i === 0 ? 1 : 0)
  mesh.setAttribute('color', new T.Float32BufferAttribute(color, 4))
  return mesh
}

const outfits = [
  { coat: '#d16b47', pants: '#344456', bag: '#34464c', shirt: '#f7e9ce', skin: '#db9c75', hair: '#322725' },
  { coat: '#e7d7aa', pants: '#3d6080', bag: '#856349', shirt: '#faf0df', skin: '#e6ae8b', hair: '#452e28' },
  { coat: '#37747c', pants: '#5a5350', bag: '#263852', shirt: '#d8e8ee', skin: '#ca9067', hair: '#201f23' }
]

// 按活动关节合并衣物和身体的几何体。行走时只更新关节姿势，不重新构建网格。
function figureParts() {
  const fabric = new T.MeshLambertMaterial({ vertexColors: true })
  const globe = new T.SphereGeometry(1, 12, 9)
  const column = new T.CylinderGeometry(.84, 1, 1, 12)
  const pose = new T.Object3D()
  const point = new T.Vector3()
  const normal = new T.Matrix3()
  function joint(parent, x, y, z, build) {
    const vertices = [], normals = [], colors = [], indexes = []
    function piece(geometry, tint, cx, cy, cz, w, h, d, lean = 0) {
      const rgb = new T.Color(tint), offset = vertices.length / 3
      pose.position.set(cx, cy, cz)
      pose.scale.set(w, h, d)
      pose.rotation.z = lean
      pose.updateMatrix()
      normal.getNormalMatrix(pose.matrix)
      const attributes = geometry.attributes
      for (let i = 0; i < attributes.position.count; i++) {
        point.fromBufferAttribute(attributes.position, i).applyMatrix4(pose.matrix)
        vertices.push(point.x, point.y, point.z)
        point.fromBufferAttribute(attributes.normal, i).applyNormalMatrix(normal)
        normals.push(point.x, point.y, point.z)
        colors.push(rgb.r, rgb.g, rgb.b)
      }
      for (const i of geometry.index.array) indexes.push(offset + i)
    }
    build((...args) => piece(globe, ...args), (...args) => piece(column, ...args))
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geometry.setIndex(indexes)
    const mesh = new T.Mesh(geometry, fabric)
    mesh.receiveShadow = true
    mesh.position.set(x, y, z)
    parent.add(mesh)
    return mesh
  }
  return joint
}

// 使用 +X 作为前向。头、肩、髋、肘和膝分别活动，鞋底零高度对应路面。
export function createPedestrian(index = 0, kit, size = 1) {
  const style = index % outfits.length
  const root = new T.Group(), makePart = kit ? kit.jointFactory(style) : figureParts()
  function joint(key, parent, x, y, z, build) {
    const part=makePart(parent,x,y,z,build,key)
    part.userData.joint=key
    return part
  }
  const { coat, pants, bag, shirt, skin, hair } = outfits[style]
  const scale = [1, .96, 1.035][style]*size
  root.scale.setScalar(scale)
  const shadow = new T.Mesh(shadowGeometry(), new T.MeshBasicMaterial({
    color: '#07171b', vertexColors: true, transparent: true, opacity: .58, depthWrite: false
  }))
  shadow.position.y = .018
  shadow.scale.set(2.6, 1, 1.26)
  root.add(shadow)
  const pelvis = joint('pelvis', root, 0, 0, 0, sphere => sphere(pants, 0, .1, 0, .57, .53, .84))
  const torso = joint('torso', pelvis, 0, .22, 0, (sphere, round) => {
    round(coat, 0, 1.1, 0, .7, 2.54, 1.02)
    sphere(coat, 0, 2.1, 0, .66, .50, 1.16)
    round(coat, 0, 2.48, 0, .54, .29, .63)
    round(coat, 0, -.1, 0, .71, .16, 1.04)
    round(shirt, 0, 2.51, 0, .46, .25, .56)
    round(skin, .05, 2.79, 0, .33, .49, .34)
    // 衣襟、背包、外袋和两条肩带。
    round(shirt, .634, 1.23, 0, .045, 2.04, .046, .048)
    round(bag, -.79, 1.35, 0, .50, 1.77, .80, .08)
    sphere(bag, -.79, 1.29, 0, .53, 1.25, .87, .08)
    sphere(bag, -1.1, .96, 0, .27, .61, .74)
    sphere(shirt, -1.34, 1.08, 0, .04, .075, .23)
    for (const side of [-1, 1]) {
      sphere(coat, .49, .54, side * .56, .079, .34, .15, -.26)
      sphere(bag, .01, 2.43, side * .67, .48, .16, .14)
      sphere(bag, .47, 1.74, side * .67, .145, .83, .105, .01)
    }
  })
  const head = joint('head', torso, .12, 3.35, 0, sphere => {
    sphere(skin, .035, -.035, 0, .57, .69, .5)
    sphere(skin, .575, -.09, 0, .095, .106, .072)
    sphere('#985745', .545, -.305, 0, .02, .024, .12)
    for (const side of [-1, 1]) {
      sphere(skin, -.03, -.075, side * .48, .124, .17, .074)
      sphere(hair, .56, .035, side * .178, .034, .042, .044)
      sphere(hair, .55, .148, side * .172, .024, .02, .086)
    }
    sphere(hair, -.22, .16, 0, .49, .65, .54)
    sphere(hair, .065, .44, 0, .61, .37, .555, .14)
    if (style === 1) sphere(hair, -.73, -.255, 0, .31, .78, .29, -.18)
    if (style === 2) {
      sphere(bag, -.05, .54, 0, .73, .38, .64)
      sphere(bag, .68, .4, 0, .46, .045, .52, -.09)
    }
  })
  const sideJoints = [-1, 1].map(side => {
    const suffix=side<0?'L':'R'
    const arm = joint('arm'+suffix, torso, 0, 2.17, side * 1.01, (sphere, round) => {
      sphere(coat, 0, -.19, 0, .344, .54, .318)
      round(coat, 0, -.78, 0, .31, 1.45, .302)
    })
    const forearm = joint('forearm'+suffix, arm, 0, -1.46, 0, (sphere, round) => {
      sphere(coat, 0, 0, 0, .29, .29, .29)
      round(coat, 0, -.605, 0, .254, 1.23, .245)
      round(shirt, 0, -1.24, 0, .22, .155, .235)
      sphere(skin, 0, -1.57, 0, .208, .354, .17)
    })
    const thigh = joint('thigh'+suffix, pelvis, 0, 0, side * .445, (sphere, round) => {
      round(pants, 0, -1, 0, .40, 2.17, .386)
      sphere(pants, 0, -.3, 0, .432, .63, .416)
    })
    const shin = joint('shin'+suffix, thigh, 0, -2.15, 0, (sphere, round) => {
      sphere(pants, 0, 0, 0, .355, .364, .35)
      round(pants, 0, -.98, 0, .317, 1.99, .31)
      round(shirt, 0, -2.05, 0, .21, .25, .218)
    })
    const shoe = joint('shoe'+suffix, shin, 0, -2.15, 0, sphere => {
      sphere(bag, .22, -.089, 0, .69, .26, .326, -.12)
      sphere(shirt, .235, -.288, 0, .712, .112, .341)
    })
    return { side, arm, forearm, thigh, shin, shoe }
  })

  // 两段腿在三维空间求解，支撑脚锁在路径上的同一点，转弯时也保持接地。
  const down=new T.Vector3(0,-1,0), up=new T.Vector3(0,1,0)
  const target=new T.Vector3(), direction=new T.Vector3(), pole=new T.Vector3()
  const knee=new T.Vector3(), lower=new T.Vector3()
  const inverse=new T.Quaternion(), desired=new T.Quaternion(), pitch=new T.Quaternion()
  const hinge=new T.Vector3(0,0,1)
  function pathLeg({side,thigh,shin,shoe},cycle,path) {
    const stride=4.4*scale, swing=Math.max(0,(cycle-.54)/.46)
    const ease=swing*swing*(3-2*swing), lift=Math.sin(Math.PI*swing)**2
    const foot=path.sample(path.travel-cycle*stride+stride*(.27+ease))
    const lateral=side*.445*scale
    const fx=foot.x+Math.sin(foot.heading)*lateral-root.position.x
    const fz=foot.z+Math.cos(foot.heading)*lateral-root.position.z
    const c=Math.cos(root.rotation.y),s=Math.sin(root.rotation.y)
    target.set((fx*c-fz*s)/scale, .4+.61*lift-pelvis.position.y,
      (fx*s+fz*c)/scale-pelvis.position.z-side*.445)
    const distance=target.length(), half=Math.min(distance,4.3)/2
    direction.copy(target).normalize()
    // 膝盖略朝外，避免转身时两条腿的网格相互穿插。
    pole.set(1,0,side*.4)
    pole.addScaledVector(direction,-pole.dot(direction)).normalize()
    knee.copy(direction).multiplyScalar(half).addScaledVector(pole,Math.sqrt(Math.max(0,2.15**2-half**2)))
    thigh.quaternion.setFromUnitVectors(down,lower.copy(knee).normalize())
    lower.copy(target).sub(knee).normalize().applyQuaternion(inverse.copy(thigh.quaternion).invert())
    shin.quaternion.setFromUnitVectors(down,lower)
    inverse.copy(thigh.quaternion).multiply(shin.quaternion).invert()
    desired.setFromAxisAngle(up,foot.heading-root.rotation.y)
      .multiply(pitch.setFromAxisAngle(hinge,-.23*lift))
    shoe.quaternion.copy(inverse).multiply(desired)
  }

  // 支撑期鞋底相对地面静止，摆动期抬脚。两段等长腿按目标脚踝位置反解膝盖弯曲角度。
  function walk(time, speed = 6.8, path) {
    const phase = (((path?path.travel/(4.4*scale):time*speed/(6.8*scale))+index*.377)%1+1)%1
    const stride = phase * Math.PI * 2
    pelvis.position.y = path ? 4.23-.12*Math.cos(2*stride) : 4.34-.15*Math.cos(2*stride)
    pelvis.position.z = -.065 * Math.sin(stride)
    torso.rotation.y = .1 * Math.cos(stride)
    torso.rotation.z = -.05 + .012 * Math.cos(2 * stride)
    head.rotation.y = -.065 * Math.cos(stride)
    for (const { side, arm, forearm, thigh, shin, shoe } of sideJoints) {
      const cycle = (phase + (side > 0 ? .5 : 0)) % 1
      if(path){
        pathLeg({side,thigh,shin,shoe},cycle,path)
        arm.rotation.z=side*.30*Math.cos(stride)-.09
        arm.rotation.x=-side*.08
        forearm.rotation.z=.34+side*.1*Math.cos(stride)
        continue
      }
      const swing = Math.max(0, (cycle - .54) / .46)
      const x = swing ? -1.836 * Math.cos(Math.PI * swing) : 1.836 - 6.8 * cycle
      const lift = Math.sin(Math.PI * swing) ** 2
      const y = pelvis.position.y - .4 - .61 * lift
      const turn = Math.atan2(x, y)
      const bend = Math.acos(Math.min(1, Math.hypot(x, y) / 4.3))
      thigh.rotation.z = turn + bend
      shin.rotation.z = -2 * bend
      shoe.rotation.z = bend - turn - .23 * lift
      arm.rotation.z = side * .34 * Math.cos(stride) - .09
      arm.rotation.x = -side * .08
      forearm.rotation.z = .34 + side * .1 * Math.cos(stride)
    }
  }
  walk(0)
  return { root, walk }
}
