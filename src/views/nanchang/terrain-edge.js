import * as T from 'three'

// Extract the actual mesh perimeter, including disconnected islands and holes.
// Sorting packed integer keys avoids keeping a large graph of all terrain faces.
export function perimeterEdges(geometry) {
  const index = geometry.getIndex()?.array
  const count = geometry.getAttribute('position')?.count || 0
  if (!index || !count || count * count > Number.MAX_SAFE_INTEGER) return []
  const keys = new Float64Array(index.length)
  let n = 0
  const add = (a, b) => { keys[n++] = Math.min(a, b) * count + Math.max(a, b) }
  for (let i = 0; i + 2 < index.length; i += 3) {
    const a = index[i], b = index[i + 1], c = index[i + 2]
    add(a, b); add(b, c); add(c, a)
  }
  keys.sort()
  const edges = []
  for (let i = 0; i < n;) {
    let j = i + 1
    while (j < n && keys[j] === keys[i]) j++
    if (j === i + 1) edges.push([Math.floor(keys[i] / count), keys[i] % count])
    i = j
  }
  return edges
}

// A shaded map edge follows the same vertices as the terrain, so there is no
// second, slightly displaced outline to shimmer when the camera rotates.
export function terrainEdge(geometry) {
  const root = new T.Group()
  const edges = perimeterEdges(geometry)
  const p = geometry.getAttribute('position')
  if (!edges.length) return root
  const positions = [], colors = [], indices = []
  const palette = [0xaec9b1, 0x799d8e, 0x557f75, 0x375e5b].map(c => new T.Color(c))
  for (const [a, b] of edges) {
    const start = positions.length / 3
    for (const id of [a, b]) {
      const x = p.getX(id), y = p.getY(id), z = p.getZ(id)
      for (const [level, height] of [y, y - 5, -115, -140].entries()) {
        positions.push(x, height, z)
        colors.push(...palette[level].toArray())
      }
    }
    for (let j = 0; j < 3; j++) {
      const k = start + j
      indices.push(k, k + 4, k + 1, k + 4, k + 5, k + 1)
    }
  }
  const wall = new T.BufferGeometry()
  wall.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  wall.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  wall.setIndex(indices)
  root.add(new T.Mesh(wall, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })))

  // Soft, outline-shaped shadow on the backing plane. It is independent of
  // the renderer's shadow map and stays stable at city-wide viewing distances.
  if (typeof document !== 'undefined') {
    geometry.computeBoundingBox()
    const bounds = geometry.boundingBox, margin = 350
    const minX = bounds.min.x - margin, minZ = bounds.min.z - margin
    const width = bounds.max.x - bounds.min.x + margin * 2
    const depth = bounds.max.z - bounds.min.z + margin * 2
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1024
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.filter = 'blur(7px)'
      ctx.strokeStyle = '#254f50'
      ctx.lineWidth = 15
      ctx.lineCap = 'round'
      ctx.beginPath()
      for (const [a, b] of edges) {
        ctx.moveTo((p.getX(a) - minX) / width * 1024, (p.getZ(a) - minZ) / depth * 1024)
        ctx.lineTo((p.getX(b) - minX) / width * 1024, (p.getZ(b) - minZ) / depth * 1024)
      }
      ctx.stroke()
      const shadow = new T.Mesh(new T.PlaneGeometry(width, depth), new T.MeshBasicMaterial({
        map: new T.CanvasTexture(canvas), transparent: true, opacity: .5, depthWrite: false
      }))
      shadow.rotation.x = -Math.PI / 2
      shadow.position.set(minX + width / 2 + 28, -145, minZ + depth / 2 + 38)
      root.add(shadow)
    }
  }
  return root
}

// Preserve the cartographic colors while adding directional relief shading.
export function shadeTerrain(geometry) {
  geometry.computeVertexNormals()
  const normal = geometry.getAttribute('normal')
  const colors = new Float32Array(normal.count * 3)
  const light = new T.Vector3(-.65, .85, .4).normalize()
  for (let i = 0; i < normal.count; i++) {
    const dot = normal.getX(i) * light.x + normal.getY(i) * light.y + normal.getZ(i) * light.z
    const shade = T.MathUtils.clamp(1 + (dot - light.y) * 1.15, .53, 1.22)
    colors.set([shade, shade, shade], i * 3)
  }
  geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
  return geometry
}
