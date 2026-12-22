import { corner, gateRoad, waterfront } from './district-layout.js'
import { itineraries } from './campus-data.js'

// 扩展副本，校内坐标校验、运营统计与 3D 拾取始终只使用原校区数据。
export function guideDistrict(campus) {
  if (campus.key !== 'nanshan') return campus
  const { shore, bridge } = waterfront()
  const nodes = { ...campus.nodes }
  const edges = campus.edges.slice()
  const sites = campus.sites.slice()
  const places = { ...campus.places }
  const tours = { ...(campus.tours ?? itineraries), river: {
    name: '出校临水', stops: ['gate', 'tea', 'bridge', 'riverside', 'gate']
  }}
  let from = 'gate'
  function step(id, point, name, story) {
    const [x, z] = point
    if (Object.hasOwn(nodes, id) || !Number.isFinite(x) || !Number.isFinite(z)) {
      throw Error('周边路网节点无效 ' + id)
    }
    nodes[id] = point
    edges.push([from, id])
    from = id
    if (name) {
      const site = { id, name, x, z, outside: true, category: '校外示意', story }
      sites.push(site)
      places[id] = site
    }
  }
  gateRoad.slice(1,-1).forEach((p,i) => step('lane' + i, p))
  step('tea', gateRoad.at(-1), '茶街路口', '灰瓦小屋沿街排开，檐下的遮阳篷是茶街的标志。沿林荫大道向南就能走到河边。')
  for (const z of [402,635,907,1160]) step('avenue' + z, corner(1240,z))
  step('bank', shore[0])
  step('bridge', bridge, '跨河桥', '从桥上望向两岸，看看石岸转弯处的柳树与河中的乌篷船。')
  from = 'bank'
  shore.slice(1,-1).forEach((p,i) => step('shore' + i, p))
  step('riverside', shore.at(-1), '滨河步道', '沿北岸向西漫步，经过一排临水的老屋。回程可沿原路走到桥头，再转向校园。')
  const streets = edges.map(pair => pair.map(id => nodes[id]))
  return { ...campus, sites, places, nodes, edges, streets, tours }
}
