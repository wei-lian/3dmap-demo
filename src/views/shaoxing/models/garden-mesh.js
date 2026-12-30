import { BufferGeometry, Color, Float32BufferAttribute, Group, IcosahedronGeometry,
  Mesh, MeshStandardMaterial, ShapeUtils, Vector2, Vector3 } from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

// All measurements in metres. Local coordinates keep the same pieces usable
// along perpendicular streets and on successive terraces.
export function workshop(seed) {
  const groups = new Map(), palette = new Map()
  const inscriptions = []
  const ico = new IcosahedronGeometry(1)
  const sphere = ico.attributes.position.array
  ico.dispose()
  const smooth = new IcosahedronGeometry(1,2)
  const rounded = smooth.attributes.position.array
  smooth.dispose()
  let pose = [0, 0, 0, 1, 0]
  let batch
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function layer(name, fn) {
    if (!groups.has(name)) groups.set(name, { vertices: [], colors: [] })
    const old = batch
    batch = groups.get(name)
    fn()
    batch = old
  }
  function world([x, y, z]) {
    const [u, v, w, c, s] = pose
    return [u + x*c - z*s, v + y, w + x*s + z*c]
  }
  function sign(text,x,y,z,width,height,color='#ffdf9f',vertical=false){
    inscriptions.push({text,center:world([x,y,z+.025]),normal:[-pose[4],0,pose[3]],width,height,color,vertical})
  }
  function local(x, y, z, angle, fn) {
    const old = pose, a = angle + Math.atan2(old[4], old[3])
    pose = [...world([x,y,z]), Math.cos(a), Math.sin(a)]
    fn()
    pose = old
  }
  function tri(a, b, c, color) {
    if (!palette.has(color)) palette.set(color, new Color(color).toArray())
    const rgb = palette.get(color)
    batch.vertices.push(...world(a), ...world(b), ...world(c))
    batch.colors.push(...rgb, ...rgb, ...rgb)
  }
  function face(a, b, c, d, color) {
    tri(a,b,c,color)
    tri(a,c,d,color)
  }
  // Rings ordered counterclockwise in the x,z plane have their inside on
  // the left. Reverse for upper faces, and for the masonry around a pool.
  function slab(outline, bottom, top, color, cap = color, holes = []) {
    const loops = [outline,...holes].map((loop,i) => {
      const p = loop.map(([x,z]) => new Vector2(x,z))
      if (ShapeUtils.isClockWise(p) !== (i > 0)) p.reverse()
      return p
    })
    const triangles = ShapeUtils.triangulateShape(loops[0],loops.slice(1))
    const vertex = ({x, y}, h) => [x,h,y]
    const points = loops.flat()
    const low = points.map(pt => vertex(pt,bottom)), high = points.map(pt => vertex(pt,top))
    for (const [i,j,k] of triangles) {
      tri(low[i],low[j],low[k],color)
      tri(high[k],high[j],high[i],cap)
    }
    for (const loop of loops) loop.forEach((p,i) => {
      const q = loop[(i+1)%loop.length]
      face(vertex(p,bottom),vertex(p,top),vertex(q,top),vertex(q,bottom),color)
    })
  }
  // Parts are placed by their bottom centre so posts and steps meet the ground.
  function box(x,y,z,w,h,d,color,cap = color) {
    const a = [x-w/2,y,z-d/2], b = [x+w/2,y,z-d/2]
    const c = [x+w/2,y,z+d/2], e = [x-w/2,y,z+d/2]
    const [f,g,j,k] = [a,b,c,e].map(([u,v,t]) => [u,v+h,t])
    face(a,b,c,e,color)
    face(f,k,j,g,cap)
    face(a,f,g,b,color)
    face(b,g,j,c,color)
    face(c,j,k,e,color)
    face(e,k,f,a,color)
  }
  function rod(a,b,r,color,s = r, sides = 6) {
    const n = new Vector3().fromArray(b).sub(new Vector3().fromArray(a)).normalize()
    const u = (Math.abs(n.y) < .95 ? new Vector3(0,1,0) : new Vector3(1,0,0)).cross(n).normalize()
    const v = n.clone().cross(u)
    const ring = (p,radius) => Array.from({ length:sides },(_,i) => {
      const t = i*Math.PI*2/sides
      return new Vector3().fromArray(p).addScaledVector(u,radius*Math.cos(t)).addScaledVector(v,radius*Math.sin(t)).toArray()
    })
    const low = ring(a,r), high = ring(b,s)
    for (let i=0;i<sides;i++) {
      const j = (i+1)%sides
      face(low[i],low[j],high[j],high[i],color)
      if (i > 0 && j) {
        tri(low[0],low[j],low[i],color)
        tri(high[0],high[i],high[j],color)
      }
    }
  }
  function stone(x,y,z,w,h,d,color,shape = sphere) {
    function vertex(i) { return [x+w*shape[i], y+h*shape[i+1], z+d*shape[i+2]] }
    for (let i=0;i<shape.length;i+=9) tri(vertex(i),vertex(i+3),vertex(i+6),color)
  }
  const carving = (...args) => stone(...args,rounded)
  function finish(id) {
    const group = new Group()
    group.name = id
    group.userData.inscriptions = inscriptions
    const solid = new MeshStandardMaterial({ vertexColors:true,roughness:.91 })
    let gold
    for (const [name,{vertices,colors}] of groups) {
      if (!vertices.length) continue
      let geo = new BufferGeometry()
      geo.setAttribute('position',new Float32BufferAttribute(vertices,3))
      geo.setAttribute('color',new Float32BufferAttribute(colors,3))
      const gilded = name.startsWith('贴金')
      if (gilded || name.startsWith('石雕')) {
        const original = geo
        geo = mergeVertices(original)
        original.dispose()
      }
      geo.computeVertexNormals()
      if(geo.index) {
        const indexed = geo
        geo = indexed.toNonIndexed()
        indexed.dispose()
      }
      const water = name === '水面'
      if(gilded && !gold) gold = new MeshStandardMaterial({vertexColors:true,roughness:.38,metalness:.22,emissive:0x321402})
      const mesh = new Mesh(geo,water ? new MeshStandardMaterial({ vertexColors:true,roughness:.38 }) : gilded ? gold : solid)
      mesh.name = name
      mesh.receiveShadow = true
      mesh.castShadow = !water
      group.add(mesh)
    }
    groups.clear()
    return group
  }
  return { random, layer, local, tri, face, slab, box, rod, stone, carving, sign, finish }
}
