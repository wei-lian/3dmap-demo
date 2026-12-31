// 南昌市域地图元数据。城市坐标使用 WGS84，场景局部坐标由 project 转成公里。
// 公开地标用于演示导航与景区切换，局部模型尺寸仍需实测资料校核。
export const city = {
  id: 'nanchang',
  name: '南昌市',
  subtitle: 'NANCHANG · JIANGXI',
  center: { lon: 115.892151, lat: 28.676493 },
  coverage: '南昌市区与主要旅游片区'
}

export const districts = [
  ['东湖区', 115.898, 28.698],
  ['西湖区', 115.878, 28.657],
  ['青云谱区', 115.915, 28.635],
  ['青山湖区', 115.949, 28.689],
  ['红谷滩区', 115.858, 28.686],
  ['新建区', 115.815, 28.694],
  ['湾里管理局', 115.732, 28.720],
  ['南昌县', 115.943, 28.545],
  ['安义县', 115.548, 28.846],
  ['进贤县', 116.242, 28.377]
].map(([name, lon, lat]) => ({ name, lon, lat }))

const districtByName = name => districts.find(d => d.name === name) || districts[0]

// 用户提供的 720 云作品本身包含 198 个南昌全景机位，统一入口可在站内切换全部机位。
export const panoramas = [{
  id: 'nc-all-panos',
  name: '南昌全景地图 · 198 个机位',
  href: 'https://www.720yun.com/vr/29028q86x4r',
  sceneCount: 198
}]

// 720 云和 360 地图作为两个独立的实景参照入口，不把外部机位伪装成本地三维模型。
export const panoramaSources = [
  { id: '720yun', name: '720 云 · 南昌全景地图', href: panoramas[0].href, note: '198 个机位' },
  { id: '360map', name: '360 地图 · 南昌市全景', href: 'https://m.map.360.cn/m/panorama/index/type=spot&city=%E5%8D%97%E6%98%8C%E5%B8%82', note: '城市景点全景' }
]

// 360 目录返回的三个景点均有可直接打开的全景场景。链接指向外部播放器，
// 页面只嵌入观看入口，不复制全景瓦片或把实景冒充成本地模型。
const panoramaAvailabilityNote = '已核对页面标题和 HTTP 响应，播放器能否播放取决于外部站点'
export const verifiedPanoramaScenes = {
  tengwang: {
    name: '滕王阁 · 太极广场',
    href: 'https://www.kuleiman.com/121841/index.html?m=360',
    directoryHref: 'https://m.map.360.cn/m/search/map_detail/pid=fca2b796423f1260&pano=1',
    source: '360 地图景点目录',
    sourceCoordinate: [115.881281, 28.68129],
    locationNote: '目录返回的景点坐标，坐标系未核实，未做测绘控制点校准',
    availabilityNote: panoramaAvailabilityNote
  },
  'wangteng-park': {
    name: '滕王阁景区 · 太极广场',
    href: 'https://www.kuleiman.com/121841/index.html?m=360',
    directoryHref: 'https://m.map.360.cn/m/search/map_detail/pid=fca2b796423f1260&pano=1',
    source: '360 地图景点目录',
    sourceCoordinate: [115.881281, 28.68129],
    locationNote: '目录返回的景点坐标，坐标系未核实，未做测绘控制点校准',
    availabilityNote: panoramaAvailabilityNote
  },
  jinfeng: {
    name: '凤凰沟风景区 · 鸟瞰茶园',
    href: 'https://720yun.com/t/bc4jkpew5O5?scene_id=4316270',
    directoryHref: 'https://m.map.360.cn/m/search/map_detail/pid=fc331fd0323b70df&pano=1',
    source: '360 地图景点目录',
    sourceCoordinate: [116.010725, 28.37738],
    locationNote: '目录返回的景点坐标，坐标系未核实，景区中心与入口位置需进一步核实',
    availabilityNote: panoramaAvailabilityNote
  },
  shengjin: {
    name: '绳金塔 · 十八罗汉雕塑群',
    href: 'https://720yun.com/t/b79jOgyOky4?scene_id=3350304',
    directoryHref: 'https://m.map.360.cn/m/search/map_detail/pid=61102cfb1818ca87&pano=1',
    source: '360 地图景点目录',
    sourceCoordinate: [115.899892, 28.660168],
    locationNote: '目录返回的景点坐标，坐标系未核实，未做测绘控制点校准',
    availabilityNote: panoramaAvailabilityNote
  }
}

// 重点街道保留路网检索入口。城市规模地图可在加载 OSM 后由路径数据补全。
export const streets = [
  ['八一大道', '东湖区', 115.899, 28.682, 1],
  ['北京西路', '东湖区', 115.884, 28.681, 1],
  ['中山路', '东湖区', 115.894, 28.689, 2],
  ['阳明路', '东湖区', 115.884, 28.700, 2],
  ['象山北路', '东湖区', 115.887, 28.690, 2],
  ['沿江中大道', '红谷滩区', 115.857, 28.688, 1],
  ['红谷中大道', '红谷滩区', 115.861, 28.680, 1],
  ['会展路', '红谷滩区', 115.855, 28.704, 2],
  ['庐山南大道', '红谷滩区', 115.856, 28.713, 1],
  ['洪都大道', '青山湖区', 115.928, 28.675, 1],
  ['解放西路', '青云谱区', 115.917, 28.647, 1],
  ['井冈山大道', '青云谱区', 115.910, 28.631, 1],
  ['金沙大道', '南昌县', 115.923, 28.570, 2],
  ['昌南大道', '南昌县', 115.902, 28.592, 1],
  ['梅岭大道', '湾里管理局', 115.748, 28.713, 2],
  ['紫阳大道', '青山湖区', 115.985, 28.684, 1],
  ['瑶湖大道', '青山湖区', 116.006, 28.687, 2]
].map(([name, area, lon, lat, rank]) => ({
  id: `street-${name}`,
  name,
  area,
  lon,
  lat,
  rank,
  size: rank === 1 ? 2800 : 1700,
  kind: '街道'
}))

// 景点按城市公共交通可达的代表性地标分组，detailModel 可按 id 加载局部模型。
const placeRows = [
  ['tengwang', '滕王阁', '东湖区', 115.876327, 28.684418, '赣江东岸的江南三大名楼之一，保留主阁、北园与临江平台。', '主阁按公开形制重构，位置采用 OSM 地标参考点，尺寸仍需测绘校核。', '历史人文'],
  ['bayi-square', '八一广场', '东湖区', 115.900, 28.676, '城市中心广场，包含纪念塔、音乐喷泉与南北轴线。', '广场边界按公开道路关系重构。', '城市地标'],
  ['autumn-water', '秋水广场', '红谷滩区', 115.8576107, 28.68647, '赣江沿岸大型滨水广场，可观看音乐喷泉与对岸灯光。', '以公开地图广场标注为参考，喷泉和入口位置尚未测绘。', '滨水空间'],
  ['bayi-museum', '南昌八一起义纪念馆', '西湖区', 115.8846098, 28.6780648, '中山路历史建筑群中的红色文化展馆。', '建筑外观按公开照片重构，位置采用 OSM 景点参考点。', '博物馆'],
  ['jiangxi-museum', '江西省博物馆', '红谷滩区', 115.8769495, 28.7092504, '赣江北岸综合博物馆，含新馆主体与前广场。', '新馆外观按公开资料重构，位置参考 OpenStreetMap 园区轮廓，入口朝向仍需核实。', '博物馆'],
  ['wangteng-park', '滕王阁景区', '东湖区', 115.876327, 28.684418, '滕王阁、压江亭与江岸园林组成的核心景区。', '以主阁作为景区导航参考点，景区边界与中心尚未测绘核实。', '景区'],
  ['meiling', '梅岭国家森林公园', '湾里管理局', 115.705132, 28.771553, '西北山地森林景区，含洪崖丹井、狮子峰等游览节点。', '中心和附近景点采用地图标注，景区边界与游线尚未测绘。', '自然风景'],
  ['hongya', '洪崖丹井', '湾里管理局', 115.72416, 28.730001, '梅岭诗词文化与溪谷景观节点。', '以公开地图景点位置为参考，游线尚未测绘。', '自然人文'],
  ['badashanren', '八大山人纪念馆', '青云谱区', 115.911904, 28.607761, '青云谱道院园林中的书画纪念馆。', '以公开地图景点位置为参考，展馆轮廓尚未独立建模。', '博物馆'],
  ['qingyunpu', '青云谱', '青云谱区', 115.912140, 28.607714, '南昌古典园林与道院遗址，水池、古树和碑刻相间。', '以公开地图标注为参考，园内入口与游线尚未测绘。', '历史园林'],
  ['shengjin', '绳金塔', '西湖区', 115.894974, 28.664260, '千年古塔及周边历史街区。', '塔体位置采用 OSM 地标参考点，比例按公开资料重构，仍需测绘校核。', '历史建筑'],
  ['yaohu', '瑶湖郊野森林公园', '青山湖区', 116.035457, 28.675721, '东部湖区湿地、林带和环湖步道。', '参考地图上的瑶湖森林公园标注，具体范围与入口尚未核实。', '湿地公园'],
  ['aixihu', '艾溪湖湿地公园', '青山湖区', 115.985509, 28.693082, '东部城市湿地，串联环湖步道、观鸟湿地和科技园区。', '以公开地图公园标注为参考，游线尚未测绘。', '湿地公园'],
  ['nanchang-star', '南昌之星摩天轮', '红谷滩区', 115.845836, 28.659402, '赣江南岸地标摩天轮和滨江公园。', '轮盘位置采用 OSM 地标参考点，轮盘与滨江平台按公开尺寸比例化，仍需测绘校核。', '城市地标'],
  ['xianghu', '象湖风景区', '青云谱区', 115.883768, 28.628316, '南部湖区、湿地和环湖步道组成的休闲景区。', '以公开地图公园标注为参考，游线尚未测绘。', '湿地公园'],
  ['laofushan', '老福山', '西湖区', 115.903, 28.663, '老福山立交和南昌老城南门户，连接八一大道与站前路。', '立交、广场与城市界面为示意模型。', '城市地标'],
  ['wanshougong', '万寿宫历史文化街区', '东湖区', 115.883204, 28.677476, '沿中山路展开的传统街巷、宫观和商业街区。', '院落与山门为展示性推定，街区边界及入口尚未测绘。', '历史建筑'],
  ['zoo', '南昌动物园', '青云谱区', 115.875303, 28.638246, '南部城市公园，包含主入口、科普馆和林下游线。', '参考地图上的南昌新动物园标注，园区边界和入口尚未测绘。', '主题公园'],
  ['nanchang-ship', '南昌舰主题园', '红谷滩区', 115.884213, 28.723405, '国防主题公园，设有南昌舰及滨江展陈空间。', '以公开地图园区景点位置为参考，舰体与码头尚未独立建模。', '城市地标'],
  ['haihun', '海昏侯国遗址公园', '新建区', 115.925841, 29.030155, '汉代海昏侯国遗址博物馆与遗址展示园区。', '以公开地图考古遗址公园标注为参考，入口与游线尚未测绘。', '历史人文'],
  ['anjian', '安义古村群', '安义县', 115.594411, 28.753833, '古村落群的街巷、祠堂和民居院落。', '以罗田村地图标注为参考，各村之间的游线尚未测绘。', '古村落'],
  ['jinfeng', '凤凰沟', '南昌县', 116.000503, 28.374032, '花卉、茶园和农田组成的郊野景观。', '以公开地图景区标注为参考，园内入口与游线尚未测绘。', '郊野景区']
]

// OSM 公开地标点采用 WGS84。景区入口复用主阁参考点，缺少可核实的独立边界中心。
// 郊野景区参考公开地图标注，边界与入口尚未测绘。
export const placeLocationSources = {
  hongya: { source: 'OpenStreetMap 景点', crs: 'WGS84', precision: '景点参考点，未测绘校准' },
  'autumn-water': { source: 'OpenStreetMap 公园标注', crs: 'WGS84', precision: '广场参考点，未测绘校准' },
  laofushan: { source: 'OpenStreetMap 周边标注', crs: 'WGS84', precision: '中心为示意定位，附近地点未测绘校准' },
  badashanren: { source: 'OpenStreetMap 景点', crs: 'WGS84', precision: '纪念馆参考点，未测绘校准' },
  wanshougong: { source: 'OpenStreetMap 景点', crs: 'WGS84', precision: '景点参考点，未测绘校准' },
  'nanchang-ship': { source: 'OpenStreetMap 景点', crs: 'WGS84', precision: '园区参考点，未测绘校准' },
  'jiangxi-museum': { source: 'OpenStreetMap 园区轮廓', crs: 'WGS84', precision: '园区多边形参考中心，建筑与入口未测绘校准', href: 'https://www.openstreetmap.org/way/971091001' },
  'bayi-museum': { source: 'OpenStreetMap', crs: 'WGS84', precision: '景点 POI 参考点，未测绘校准建筑中心与朝向', href: 'https://www.openstreetmap.org/?mlat=28.6780648&mlon=115.8846098#map=18/28.6780648/115.8846098' },
  tengwang: { source: 'OpenStreetMap', crs: 'WGS84', precision: '地标参考点，未测绘校准', href: 'https://www.openstreetmap.org/?mlat=28.684418&mlon=115.876327#map=18/28.684418/115.876327' },
  'wangteng-park': { source: 'OpenStreetMap 主阁参考点', crs: 'WGS84', precision: '景区共用主阁导航点，独立中心未核实', href: 'https://www.openstreetmap.org/?mlat=28.684418&mlon=115.876327#map=18/28.684418/115.876327' },
  shengjin: { source: 'OpenStreetMap', crs: 'WGS84', precision: '地标参考点，未测绘校准', href: 'https://www.openstreetmap.org/?mlat=28.664260&mlon=115.894974#map=18/28.664260/115.894974' },
  'nanchang-star': { source: 'OpenStreetMap', crs: 'WGS84', precision: '地标参考点，未测绘校准', href: 'https://www.openstreetmap.org/?mlat=28.659402&mlon=115.845836#map=18/28.659402/115.845836' },
  ...Object.fromEntries(['meiling', 'haihun', 'anjian', 'jinfeng', 'zoo', 'qingyunpu', 'yaohu', 'aixihu', 'xianghu']
    .map(id => [id, { source: 'OpenStreetMap 地图标注', crs: 'WGS84', precision: '地图参考点，入口与范围未测绘校准' }]))
}

export const places = placeRows.map(([id, name, area, lon, lat, description, precision, kind]) => ({
  id,
  name,
  area,
  lon,
  lat,
  description,
  precision,
  kind,
  locationSource: placeLocationSources[id] || null,
  yaw: 0,
  pano: panoramas.filter(p => p.name === name || (name === '滕王阁景区' && p.name === '滕王阁'))
}))

export const campus = { id: 'campus', name: '南昌大学前湖校区', area: '红谷滩区', lon: 115.786, lat: 28.646 }

// 局部坐标单位为 km，和绍兴城市投影保持一致的接口形状。
export function project({ lon, lat }) {
  const [clon, clat] = [city.center.lon, city.center.lat]
  return [(lon - clon) * 96.7, (clat - lat) * 110.85]
}

export function districtFor(place) {
  return districtByName(place.area)
}

export function findPlace(id) {
  return places.find(p => p.id === id)
}

export const defaultPlace = places[0]

// Three.js 场景使用厘米级的演示坐标。保留经纬度字段用于检索，下面的兼容导出
// 将城市资料转换成场景所需的局部坐标和表现属性，避免把展示数据误当成测绘数据。
const scenePoint = item => {
  const [x, z] = project(item)
  return { x: x * 100, z: z * 100 }
}

const categoryColors = {
  '历史人文': '#e6b778',
  '城市地标': '#e48e70',
  '滨水空间': '#79c9c4',
  '博物馆': '#b5a3de',
  '景区': '#8fc791',
  '自然风景': '#80c49b',
  '历史园林': '#c4a882',
  '湿地公园': '#6ebbc6',
  '古村落': '#d0ac83',
  '郊野景区': '#a8c987',
  '主题公园': '#d28c9e',
  '遗址公园': '#b99372'
}

export const nanchangPlaces = places.map((place, index) => ({
  ...place,
  ...scenePoint(place),
  panoramaHref: panoramas[0].href,
  panorama360Href: verifiedPanoramaScenes[place.id]?.href || panoramaSources[1].href,
  panorama360DirectoryHref: verifiedPanoramaScenes[place.id]?.directoryHref || panoramaSources[1].href,
  panorama360SceneName: verifiedPanoramaScenes[place.id]?.name || '南昌市景点全景目录',
  panorama360LocationNote: verifiedPanoramaScenes[place.id]?.locationNote || '外部目录未提供已核实的景点场景坐标',
  panorama360AvailabilityNote: verifiedPanoramaScenes[place.id]?.availabilityNote || '目录可用性由外部站点提供',
  panoramaCount: panoramas[0].sceneCount,
  color: categoryColors[place.kind] || '#8ed8d7',
  height: 34 + (index % 5) * 8,
  category: place.kind,
  detail: place.precision
}))

const roadAngles = {
  '八一大道': Math.PI / 2,
  '北京西路': 0.04,
  '中山路': Math.PI / 2,
  '阳明路': 0.22,
  '象山北路': 0.12,
  '沿江中大道': 0.08,
  '红谷中大道': 0.09,
  '会展路': Math.PI / 2,
  '庐山南大道': 0.04,
  '洪都大道': 0.14,
  '解放西路': 0.12,
  '井冈山大道': Math.PI / 2,
  '金沙大道': 0.08,
  '昌南大道': 0.04,
  '梅岭大道': -0.18,
  '紫阳大道': 0.06,
  '瑶湖大道': Math.PI / 2
}

export const nanchangRoads = streets.map(street => ({
  ...street,
  ...scenePoint(street),
  length: street.size * .1,
  width: street.rank === 1 ? 3 : 2,
  angle: roadAngles[street.name] ?? 0
}))

export const nanchangDistricts = districts.map(district => ({
  ...district,
  ...scenePoint(district)
}))


