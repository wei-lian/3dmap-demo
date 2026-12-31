// 南昌局部图以米为单位绘制，坐标与街区轮廓数据一致。
const SPAN = 640
const SIZE = 400
const ROAD_WIDTH = [26, 22, 17, 13, 10, 7, 3, 5, 8]

function bounds(path) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity
  for (let i = 0; i + 1 < path.length; i += 2) {
    x0 = Math.min(x0, path[i]); x1 = Math.max(x1, path[i])
    z0 = Math.min(z0, path[i + 1]); z1 = Math.max(z1, path[i + 1])
  }
  return [x0, z0, x1, z1]
}

export function walkPlanData(city, buildings, green) {
  const feature = (kind, path) => ({ kind, path, bounds: bounds(path) })
  return {
    roads: city.roads.map(([kind, path]) => feature(kind, path)),
    streams: city.streams.map(([kind, path]) => feature(kind, path)),
    water: city.lakes.filter(rings => rings[0]?.length).map(rings => ({ rings, bounds: bounds(rings[0]) })),
    green: green.filter(([, rings]) => rings[0]?.length).map(([kind, rings]) => ({ kind, rings, bounds: bounds(rings[0]) })),
    buildings: buildings.map(([height, path]) => feature(height, path))
  }
}

export function drawWalkPlan(ctx, data, x, z, places = []) {
  const cx = x * 10, cz = z * 10, left = cx - SPAN / 2, top = cz - SPAN / 2
  const scale = SIZE / SPAN
  const visible = ([x0, z0, x1, z1]) => x0 <= left + SPAN && x1 >= left && z0 <= top + SPAN && z1 >= top
  const path = points => {
    if (points.length < 4) return
    ctx.moveTo((points[0] - left) * scale, (points[1] - top) * scale)
    for (let i = 2; i + 1 < points.length; i += 2) ctx.lineTo((points[i] - left) * scale, (points[i + 1] - top) * scale)
  }
  ctx.clearRect(0, 0, SIZE, SIZE)
  ctx.fillStyle = '#e4e6d0'; ctx.fillRect(0, 0, SIZE, SIZE)
  if (!data) return
  for (const item of data.green) if (visible(item.bounds)) {
    ctx.fillStyle = item.kind === 'wood' ? '#88a87e' : '#abc593'
    ctx.beginPath(); for (const ring of item.rings) { path(ring); ctx.closePath() } ctx.fill('evenodd')
  }
  ctx.fillStyle = '#80bbc1'
  for (const item of data.water) if (visible(item.bounds)) {
    ctx.beginPath(); for (const ring of item.rings) { path(ring); ctx.closePath() } ctx.fill('evenodd')
  }
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.strokeStyle = '#80bbc1'; ctx.lineWidth = 2
  for (const item of data.streams) if (visible(item.bounds)) { ctx.beginPath(); path(item.path); ctx.stroke() }
  ctx.fillStyle = '#b6a88d'; ctx.strokeStyle = '#9c927e'; ctx.lineWidth = .6
  for (const item of data.buildings) if (visible(item.bounds)) {
    ctx.beginPath(); path(item.path); ctx.closePath(); ctx.fill(); ctx.stroke()
  }
  for (let kind = 8; kind >= 0; kind--) {
    ctx.beginPath()
    for (const item of data.roads) if (item.kind === kind && visible(item.bounds)) path(item.path)
    ctx.strokeStyle = kind < 3 ? '#c5a17a' : '#c4bda6'; ctx.lineWidth = Math.max(1.3, (ROAD_WIDTH[kind] || 6) * scale + 1.3); ctx.stroke()
    ctx.strokeStyle = kind < 3 ? '#efca90' : '#fff7dc'; ctx.lineWidth = Math.max(.8, (ROAD_WIDTH[kind] || 6) * scale); ctx.stroke()
  }
  for (const place of places) {
    const px = (place.x * 10 - left) * scale, py = (place.z * 10 - top) * scale
    if (px < 0 || px > SIZE || py < 0 || py > SIZE) continue
    ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2)
    ctx.fillStyle = '#be6542'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke()
  }
}

export async function loadWalkPlan(signal) {
  const read = async name => {
    const response = await fetch(`/nanchang/${name}.json`, { signal })
    if (!response.ok) throw new Error(`地图数据 ${response.status}`)
    return response.json()
  }
  const [city, buildings, green] = await Promise.all([read('city'), read('buildings'), read('green-areas')])
  return walkPlanData(city, buildings, green)
}
