// OpenFreeMap z14 的 OSM POI 点，坐标为 WGS84。点位仅用于地图定位，
// 不表示已测绘的入口、景区边界或可步行路线。相邻地点可能位于景区外。
export const scenicMapSource = {
  name: 'OpenStreetMap via OpenFreeMap',
  attribution: '© OpenStreetMap contributors',
  copyright: 'https://www.openstreetmap.org/copyright',
  tileZoom: 14
}

function point(name, lon, lat, kind, tile) {
  return { name, lon, lat, kind, tile, source: 'OpenStreetMap via OpenFreeMap' }
}

const bada = '14-13467-6832', wanshou = '14-13465-6828'
const ship = '14-13466-6826', hongya = '14-13458-6825'

// center 为地图标注参考点，stops 为附近有独立名称的地图标注。
export const scenicMapStops = {
  'autumn-water': {
    center: point('秋水广场', 115.8576107, 28.68647, 'park', '14-13464-6828'),
    stops: [
      point('绿地中央广场B区', 115.8503687, 28.6906724, 'garden', '14-13464-6827'),
      point('南昌中顺公园', 115.8574015, 28.6908418, 'park', '14-13464-6827')
    ]
  },
  laofushan: {
    center: point('老福山街心花园', 115.9050751, 28.6657051, 'park', '14-13466-6829'),
    stops: [
      point('天佑铁路广场', 115.9086853, 28.6628809, 'park', '14-13467-6829'),
      point('张恨水故居', 115.8981174, 28.6618077, 'attraction', '14-13466-6829')
    ]
  },
  badashanren: {
    center: point('八大山人纪念馆', 115.911904, 28.607761, 'museum', bada),
    stops: [
      point('八大山人真迹馆', 115.911888, 28.608788, 'art_gallery', bada),
      point('八大山人研究中心', 115.911089, 28.609014, 'museum', bada),
      point('彭友善美术馆', 115.914023, 28.608208, 'art_gallery', bada)
    ]
  },
  wanshougong: {
    center: point('万寿宫', 115.883204, 28.677476, 'place_of_worship', wanshou),
    stops: [
      point('豫章十景·铁柱仙踪', 115.883215, 28.677227, 'attraction', wanshou),
      point('许真君', 115.883285, 28.676898, 'art_gallery', wanshou),
      point('宝庆银楼', 115.883194, 28.678404, 'attraction', wanshou),
      point('南昌眼镜展览馆', 115.883489, 28.678780, 'museum', wanshou)
    ]
  },
  'nanchang-ship': {
    center: point('南昌舰主题园', 115.884213, 28.723405, 'theme_park', ship),
    stops: [point('南昌舰163号', 115.886090, 28.721914, 'museum', ship)]
  },
  hongya: {
    center: point('洪崖丹井', 115.724160, 28.730001, 'attraction', hongya),
    stops: [
      point('豫章十景·洪崖丹井', 115.723431, 28.731243, 'attraction', hongya),
      point('翠岩禅寺', 115.725539, 28.729737, 'attraction', hongya),
      point('紫清山文旅小镇', 115.720228, 28.729987, 'attraction', hongya)
    ]
  }
}
