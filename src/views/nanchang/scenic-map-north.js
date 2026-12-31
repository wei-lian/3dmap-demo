// OpenStreetMap POI and place labels from OpenFreeMap vector tiles, WGS84.
// These are map label positions, not surveyed entrances or verified walking routes.
// The vector IDs are OpenFreeMap feature IDs and are retained for provenance.
function point(name, lon, lat, kind, tile, vectorId) {
  return { name, lon, lat, kind, tile, vectorId, source: 'OpenStreetMap via OpenFreeMap' }
}

export const scenicMapNorth = {
  meiling: {
    center: point('梅岭国家森林公园', 115.705132, 28.771553, 'nature_reserve', '12-3364-1705', 14907083232),
    // Nearby attractions in the wider Meiling area. Park boundaries are not verified.
    stops: [
      point('神龙潭', 115.706865, 28.783115, 'attraction', '14-13457-6823', 45629448981),
      point('竹海明珠', 115.732673, 28.799513, 'attraction', '14-13459-6822', 4606659122),
      point('新豫章十景·梅岭奇秀', 115.671524, 28.746699, 'attraction', '14-13456-6825', 130344161541),
      point('洗脚坞', 115.673912, 28.75198, 'attraction', '14-13456-6824', 25337037141)
    ]
  },
  haihun: {
    center: point('南昌汉代海昏侯国国家考古遗址公园', 115.925841, 29.030155, 'park', '14-13467-6810', 8287832522),
    stops: [
      point('南昌汉代海昏侯国遗址博物馆', 115.934896, 29.033668, 'museum', '14-13468-6810', 201480553),
      point('M1海昏侯墓', 115.942304, 29.033213, 'attraction', '14-13468-6810', 135254730791),
      point('M2侯夫人墓', 115.942733, 29.033232, 'attraction', '14-13468-6810', 135243246911),
      point('K1车马坑', 115.942009, 29.033307, 'attraction', '14-13468-6810', 135254730781),
      point('海昏侯紫金城遗址', 115.95836, 29.038968, 'attraction', '14-13469-6809', 13609325962)
    ]
  },
  anjian: {
    center: point('罗田村', 115.594411, 28.753833, 'village', '12-3363-1706', 24933360351),
    stops: [
      point('京台村', 115.588467, 28.749657, 'village', '12-3363-1706', 24933625101),
      point('水南村', 115.597184, 28.74699, 'attraction', '14-13452-6825', 45852791361),
      point('黄氏宗祠', 115.59741, 28.747089, 'attraction', '14-13452-6825', 45852791371),
      point('新豫章十景·古村寻幽', 115.593676, 28.752112, 'attraction', '14-13452-6824', 130344161551)
    ]
  },
  jinfeng: {
    center: point('江西省凤凰沟风景区', 116.000503, 28.374032, 'attraction', '14-13471-6844', 2334813732),
    // No independently named internal POIs verified in the available vector data.
    stops: []
  }
}
