import * as T from 'three'
import { reserved } from './local-sites.js'

// Atlas units are km. Footprints in buildings.json and placement records in
// blocks.bin use metres in the same frame. Keep the two layers distinguishable.
const cellSize = 4
const roofs = [0xa8bdc3, 0xbcb8aa, 0x98adb9, 0xc5b7a4]
const tint = [0xfffcf5, 0xf5faff, 0xfdf4e6, 0xeef3f2]

// The atlas draws two planes per 375 m cell. Bilinear interpolation within a
// cell would leave some houses suspended on the steeper hillsides.
export function grade(x, z, sample) {
  const step = .375
  let left = Math.floor(x / step) * step, top = Math.floor(z / step) * step
  const sign = x - left + z - top > step ? -1 : 1
  if (sign < 0) { left += step; top += step }
  const corner = sample(left, top)
  const dx = (sample(left + sign * step, top) - corner) / (step * sign)
  const dz = (sample(left, top + sign * step) - corner) / (step * sign)
  return { y: corner + dx * (x - left) + dz * (z - top), dx, dz }
}

// Non-indexed faces keep the masonry corners sharp. XZ rings are clockwise
// seen from above, so a roof triangle uses the reverse winding.
function builder() {
  const positions = [], colors = [], color = new T.Color()
  function tri(a, b, c, shade) {
    color.setHex(shade)
    positions.push(...a, ...b, ...c)
    for (let k = 0; k < 3; k++) colors.push(color.r, color.g, color.b)
  }
  function band(lo, hi, shade) {
    for (let i = 0; i < lo.length; i++) {
      const j = (i + 1) % lo.length
      tri(lo[i], hi[i], hi[j], shade)
      tri(lo[i], hi[j], lo[j], shade)
    }
  }
  function finish() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.computeVertexNormals()
    return g
  }
  return { tri, band, finish }
}

export function blockPrototype(style) {
  const { tri, band, finish } = builder()
  const ring = (y, radius = .5) => [
    [-radius,y,-radius], [radius,y,-radius], [radius,y,radius], [-radius,y,radius]
  ]
  function cap(r, shade) {
    tri(r[0], r[2], r[1], shade)
    tri(r[0], r[3], r[2], shade)
  }
  const bottom = ring(-1)
  if (style === 'far') {
    band(bottom, ring(1), 0xfff9ed)
    cap(ring(1), 0xb3c0c1)
  } else if (style === 'tower') {
    const levels = [-1, .12, .22, .76, .86, .91]
    const shades = [0xdad9d0, 0xa3bac2, 0xfff9ec, 0xa8bfc8, 0xfffbef]
    for (let i = 0; i < shades.length; i++) band(ring(levels[i]), ring(levels[i+1]), shades[i])
    cap(ring(.91), 0xb7c6c8)
    band(ring(.91, .32), ring(1, .32), 0xfaf5e9)
    cap(ring(1, .32), 0xb6b3a9)
  } else {
    const industrial = style === 'factory'
    const eave = ring(.84)
    band(bottom, ring(.2), 0xdcd5c6)
    band(ring(.2), eave, 0xfffbed)
    for(const side of [-1,1]){
      const z=.503*side
      for(const row of industrial?[.47]:[.14,.53]){
        for(const v of [-.21,.21]){
          const a=(v+.072)*side,b=(v-.072)*side
          tri([z,row,a],[z,row,b],[z,row+.18,b],0x5b7177)
          tri([z,row,a],[z,row+.18,b],[z,row+.18,a],0x5b7177)
        }
        for(const u of [-.3,0,.3]){
          const x=(u-.081)*side,y=(u+.081)*side
          tri([x,row,z],[y,row,z],[y,row+.18,z],0x62797d)
          tri([x,row,z],[y,row+.18,z],[x,row+.18,z],0x62797d)
        }
      }
    }
    const [a,b,c,d] = eave, l = [-.5,1,0], r = [.5,1,0]
    tri(a,d,l,0xfff6eb)
    tri(b,r,c,0xfff6eb)
    const dark = industrial ? 0x789aae : 0x4f5e64
    const light = industrial ? 0x95b9bf : 0x697071
    tri(a,l,r,dark); tri(a,r,b,dark)
    tri(d,c,r,light); tri(d,r,l,light)
  }
  return finish()
}

function* measured(homes, heightAt, material, shade) {
  const buildings = builder(), shadows = builder()
  let prepared=0
  for (const [height, points] of homes) {
    if(++prepared%96===0)yield
    const ring = []
    for (let i = 0; i < points.length; i += 2) {
      const p = new T.Vector2(points[i] / 1000, points[i + 1] / 1000)
      if (!ring.at(-1)?.equals(p)) ring.push(p)
    }
    if (ring[0]?.equals(ring.at(-1))) ring.pop()
    if (ring.length < 3 || !T.ShapeUtils.area(ring)) continue
    if (ring.some(p => reserved(p.x, p.y))) continue
    if (T.ShapeUtils.isClockWise(ring)) ring.reverse()
    const h = (height || 9) / 1000
    const base = ring.map(p => [p.x, grade(p.x, p.y, heightAt).y - .001, p.y])
    const y = Math.max(...base.map(p => p[1])) + h + .001
    const top = ring.map(p => [p.x, y, p.y])
    const shadow = ring.map(p => {
      const x = p.x + h * .38, z = p.y - h * .31
      return [x, grade(x, z, heightAt).y + .00045, z]
    })
    const roof = roofs[Math.abs(points[0]) % roofs.length]
    buildings.band(base, top, 0xfff9ed)
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(ring, [])) {
      buildings.tri(top[a], top[c], top[b], roof)
      shadows.tri(shadow[a], shadow[c], shadow[b], 0xffffff)
    }
  }
  const group = new T.Group()
  group.name = '地图建筑轮廓'
  group.add(new T.Mesh(buildings.finish(), material), new T.Mesh(shadows.finish(), shade))
  return group
}

export function cityBlocks(homes, heightAt, blocks) {
  const root = new T.Group(), cells = new Map()
  root.name = '建筑轮廓与街坊示意'
  root.visible = false
  const stone = new T.MeshLambertMaterial({ vertexColors: true })
  const shade = new T.MeshBasicMaterial({
    color: 0x364947, transparent: true, opacity: .19, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
  })
  const forms = { far: blockPrototype('far'), house: blockPrototype('house'), factory: blockPrototype('factory'), tower: blockPrototype('tower') }
  const plane = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const bin = new DataView(blocks)
  if (bin.byteLength % 16) throw new Error('街坊数据不完整')
  // Record layout: int32 x,z / uint8 width,depth,height,use / int16 yaw
  // in 1/10000 radians / uint16 style seed. See blocks.py for the compiler.
  for (let i = 0; i < bin.byteLength; i += 16) {
    if (reserved(bin.getInt32(i,true)/1000,bin.getInt32(i+4,true)/1000,Math.hypot(bin.getUint8(i+8),bin.getUint8(i+9))*.0005)) continue
    const cx = Math.floor(bin.getInt32(i, true) / 1000 / cellSize)
    const cz = Math.floor(bin.getInt32(i + 4, true) / 1000 / cellSize)
    const key = cx + ',' + cz
    if (!cells.has(key)) cells.set(key, { x: (cx + .5) * cellSize, z: (cz + .5) * cellSize, sites: [] })
    cells.get(key).sites.push(i)
  }
  let mapped
  const footprints=measured(homes,heightAt,stone,shade)
  function nextFootprints() {
    if(mapped)return
    const next=footprints.next()
    if(next.done) {
      mapped=next.value
      root.add(mapped)
    }
  }
  function makeCell(cell) {
    const g = new T.Group()
    g.name = '街坊示意'
    const groups = { factory: [], tower: [], house: [] }
    for (const i of cell.sites) {
      const key = bin.getUint8(i + 11) === 2 ? 'factory' : bin.getUint8(i + 10) > 18 ? 'tower' : 'house'
      groups[key].push(i)
    }
    const ground = new T.InstancedMesh(plane, shade, cell.sites.length)
    ground.name = '脚影'
    const matrix = new T.Matrix4(), scale = new T.Vector3(), color = new T.Color()
    let index = 0
    for (const [kind, list] of Object.entries(groups)) {
      if (!list.length) continue
      const mesh = new T.InstancedMesh(forms[kind], stone, list.length)
      mesh.name = kind
      for (const [j, i] of list.entries()) {
        const x = bin.getInt32(i, true) / 1000, z = bin.getInt32(i + 4, true) / 1000
        const { y, dx, dz } = grade(x, z, heightAt)
        const w = bin.getUint8(i + 8) / 1000, d = bin.getUint8(i + 9) / 1000
        const height = bin.getUint8(i + 10) / 1000
        const h = Math.max(height, height * .5 + Math.hypot(dx, dz) * Math.hypot(w, d) * .5)
        const yaw = -bin.getInt16(i + 12, true) / 10000
        mesh.setMatrixAt(j, matrix.makeRotationY(yaw).scale(scale.set(w, h, d)).setPosition(x, y, z))
        mesh.setColorAt(j, color.setHex(tint[bin.getUint16(i + 14, true) % tint.length]))
        matrix.makeRotationY(yaw).scale(scale.set(w * 1.11, 1, d * 1.1))
        const e = matrix.elements
        e[1] = dx * e[0] + dz * e[2]
        e[9] = dx * e[8] + dz * e[10]
        ground.setMatrixAt(index++, matrix.setPosition(
          x + h * .31, y + .00048 + h * (.31 * dx - .28 * dz), z - h * .28))
      }
      g.add(mesh)
    }
    g.add(ground)
    root.add(g)
    cell.group = g
    cell.shade = ground
  }

  // 展示页可在向城中俯冲前分帧预建目标周边。原地图仍在第一次放大时按需准备。
  function* prepare(x,z) {
    while(!mapped){nextFootprints();yield}
    for(const cell of cells.values()) {
      if(cell.group||Math.hypot(cell.x-x,cell.z-z)>33)continue
      makeCell(cell)
      cell.group.visible=false
      yield
    }
  }
  function update(x, z, distance) {
    root.visible = distance <= 30
    if (!root.visible) return
    while(!mapped)nextFootprints()
    mapped.children[1].visible = distance < 11
    const radius = Math.min(23, distance * 1.43) + cellSize * .71
    for (const cell of cells.values()) {
      const r = Math.hypot(x - cell.x, z - cell.z)
      if (r > radius) {
        if (cell.group) cell.group.visible = false
        continue
      }
      if (!cell.group) makeCell(cell)
      cell.group.visible = true
      cell.shade.visible = distance < 11 && r < 10
      const detail = distance < 8 && r < 7
      for (const m of cell.group.children) if (m !== cell.shade) m.geometry = detail ? forms[m.name] : forms.far
    }
  }
  function dispose() {
    root.traverse(m => { if (m.isInstancedMesh) m.dispose() })
    mapped?.children.forEach(m => m.geometry.dispose())
    Object.values(forms).forEach(g => g.dispose())
    plane.dispose()
    stone.dispose()
    shade.dispose()
    cells.clear()
    root.clear()
  }
  return { root, update, prepare, dispose }
}
