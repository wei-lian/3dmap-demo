import { BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial } from 'three'

// Each craft/building is a separate mesh. Bake its local coordinate system and
// pigment into the vertices, keeping one material across hundreds of small parts.
export function townWorkshop(name, seed, streetLights = false) {
  const root = new Group()
  root.name = name
  const paint = new MeshStandardMaterial({ vertexColors: true, roughness: 0.87 })
  paint.name = '木石与瓦 · 顶点色'
  let positions = [], colors = [], origin = [0, 0, 0], cos = 1, sin = 0
  const palette = new Map()
  const emitters = []
  // 街景在合批前标记灯具和亮窗的顶点范围，屋檐与深色车漆不参与发光。
  function lit(strength, draw) {
    const start = positions.length / 3
    draw()
    if (streetLights && strength) emitters.push([start, positions.length / 3, strength])
  }
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const pick = choices => choices[Math.floor(random() * choices.length)]
  const transform = ([x, y, z]) => [
    origin[0] + x * cos + z * sin, origin[1] + y, origin[2] - x * sin + z * cos
  ]
  function inscribe(text, u, v, depth, w, h) {
    const [x, y, z] = transform([u, v, depth + .01])
    root.userData.inscriptions ??= []
    root.userData.inscriptions.push({ text, x, y, z, w, h, yaw: Math.atan2(sin, cos) })
  }
  function place(x, y, z, angle, draw) {
    const parent = [origin, cos, sin]
    origin = transform([x, y, z])
    const c = Math.cos(angle), s = Math.sin(angle)
    ;[cos, sin] = [cos * c - sin * s, sin * c + cos * s]
    draw()
    ;[origin, cos, sin] = parent
  }
  function part(label, draw, material = paint) {
    draw()
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
    if (streetLights) {
      const levels = new Uint8Array(positions.length / 3)
      for (const [start, end, strength] of emitters) levels.fill(Math.round(strength * 255), start, end)
      geometry.setAttribute('lightLevel', new BufferAttribute(levels, 1, true))
      emitters.length = 0
    }
    geometry.computeVertexNormals()
    const mesh = new Mesh(geometry, material)
    mesh.name = label
    mesh.castShadow = material === paint
    mesh.receiveShadow = true
    root.add(mesh)
    positions = []
    colors = []
  }
  // Points on a face are ordered counterclockwise viewed from outside.
  function face(points, color) {
    if (!palette.has(color)) palette.set(color, new Color(color))
    const { r, g, b } = palette.get(color)
    const [a, b0, ...end] = points.map(transform)
    let prev = b0
    for (const next of end) {
      positions.push(...a, ...prev, ...next)
      colors.push(r, g, b, r, g, b, r, g, b)
      prev = next
    }
  }
  function solid(front, back, color, sides = color) {
    face(front, color)
    face(back.slice().reverse(), color)
    for (let i = 0; i < front.length; i++) {
      const j = (i + 1) % front.length
      face([front[i], back[i], back[j], front[j]], sides)
    }
  }
  function profile(points, z, depth, color, endDepth = depth) {
    function side(sign) {
      return points.map(([x, y], i) => [x, y, z + sign * (i === 1 || i === 2 ? endDepth : depth) / 2])
    }
    solid(side(1), side(-1), color)
  }
  // All vertical distances for box and turn are measured from their foot.
  function box(x, y, z, width, height, depth, color) {
    const l = x - width / 2, r = x + width / 2
    profile([[l, y], [r, y], [r, y + height], [l, y + height]], z, depth, color)
  }
  function turn(x, y, z, rings, count, color, scaleZ = 1) {
    let bottom
    for (const [elevation, radius] of rings) {
      const top = Array.from({ length: count }, (_, i) => {
        const a = i * 2 * Math.PI / count
        return [x + Math.cos(a) * radius, y + elevation, z + Math.sin(a) * radius * scaleZ]
      })
      if (!bottom) face(top, color)
      else for (let i = 0; i < count; i++) {
        const j = (i + 1) % count
        face([bottom[i], top[i], top[j], bottom[j]], color)
      }
      bottom = top
    }
    face(bottom.reverse(), color)
  }
  // Square timber beam or a rectangular stone coping on an incline.
  function beam([x, y, z], [tx, ty, tz], w, h, color) {
    const run = Math.hypot(tx - x, tz - z)
    const len = Math.hypot(run, ty - y)
    const dx = (ty - y) * h / (2 * len), dy = run * h / (2 * len)
    place(x, y, z, Math.atan2(z - tz, tx - x), () =>
      profile([[dx, -dy], [run + dx, ty - y - dy], [run - dx, ty - y + dy], [-dx, dy]], 0, w, color))
  }
  return { root, part, pick, random, place, face, solid, box, turn, profile, beam, inscribe, lit }
}
