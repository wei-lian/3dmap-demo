import { plan } from './paths.js'

// 周边距离从当前查看的地点沿步行路网计算，与人物当前行程分开。
// 服务点共用所在建筑的入口，标明同一停靠点，避免创建零长度行程。
export function nearbyPlaces(campus, explorer, object, count = 4) {
  const start = object.site?.id
  if (!campus.places[start]) return []
  const entries = campus.sites.map(site => explorer.getObjectInfo(explorer.idOf(site.id)))
  return [...entries, ...explorer.facilities]
    .filter(item => item.id !== object.id && !(object.building && item.site.id === start && item.building))
    .map(item => {
      const meters = item.site.id === start ? 0 : plan(campus, [start, item.site.id]).meters
      return { id: item.id, name: item.name, meters, minutes: Math.ceil(meters / 70), type: item.type }
    })
    .sort((a, b) => a.meters - b.meters)
    .slice(0, count)
}
