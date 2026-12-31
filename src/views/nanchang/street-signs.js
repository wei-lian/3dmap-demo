import * as T from 'three'

// Bake street and shop signs into one atlas. Geometry is in the same local
// metre coordinates as the street workshop, so it can follow the terrain.
export function addStreetSigns(root) {
  const notes = (root.userData.inscriptions || []).filter(n => n.text && n.w > 0 && n.h > 0).slice(0, 160)
  if (!notes.length || typeof document === 'undefined') return
  const cols = 8, rows = Math.ceil(notes.length / cols), cellW = 256, cellH = 64
  const canvas = document.createElement('canvas')
  canvas.width = cols * cellW
  canvas.height = rows * cellH
  const ctx = canvas.getContext('2d'), positions = [], uvs = []
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const [i, note] of notes.entries()) {
    const col = i % cols, row = Math.floor(i / cols), x = col * cellW, y = row * cellH
    const text = String(note.text)
    ctx.font = `600 ${Math.min(43, 220 / Math.max(1, [...text].length))}px "Microsoft YaHei", sans-serif`
    ctx.fillStyle = note.color || '#fff7dc'
    ctx.fillText(text, x + cellW / 2, y + cellH / 2, cellW - 14)
    const c = Math.cos(note.yaw || 0), s = Math.sin(note.yaw || 0)
    const corner = (u, v) => [note.x + c * u, note.y + v, note.z - s * u]
    const a = corner(-note.w / 2, -note.h / 2), b = corner(note.w / 2, -note.h / 2)
    const d = corner(-note.w / 2, note.h / 2), e = corner(note.w / 2, note.h / 2)
    positions.push(...a, ...b, ...e, ...a, ...e, ...d)
    const u0 = col / cols, u1 = (col + 1) / cols
    const v0 = 1 - (row + 1) / rows, v1 = 1 - row / rows
    uvs.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const mesh = new T.Mesh(geometry, new T.MeshBasicMaterial({ map, transparent: true, alphaTest: .12,
    side: T.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetUnits: -2 }))
  mesh.name = '街牌文字'
  root.add(mesh)
}
