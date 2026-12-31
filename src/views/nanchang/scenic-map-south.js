// OpenFreeMap z14 的 OpenStreetMap 命名点，坐标为 WGS84。
// 各点是地图参考位置，不表示已测绘入口或确认属于景区边界内。
function point(name, lon, lat, kind, tile) {
  return { name, lon, lat, kind, tile, source: 'OpenStreetMap via OpenFreeMap' }
}

const southZoo = '14-13465-6830', qingyunpu = '14-13467-6832'
const yaohu = '14-13472-6828', aixi = '14-13470-6827', xianghu = '14-13466-6831'

export const scenicMapSouth = {
  zoo: {
    center: point('南昌新动物园', 115.875303, 28.638246, 'zoo', southZoo),
    // 园区标注和周边独立地点，均未核实为园内游线。
    stops: [
      point('南昌新动物园（园区标注）', 115.873055, 28.634964, 'park', southZoo),
      point('南昌华侨城运动公园', 115.877550, 28.634738, 'park', southZoo),
      point('南昌华侨城玛雅乐园', 115.885189, 28.635666, 'theme_park', '14-13466-6830')
    ]
  },
  qingyunpu: {
    center: point('新豫章十景·云谱丹青', 115.912140, 28.607714, 'attraction', qingyunpu),
    stops: [
      point('八大山人纪念馆', 115.911904, 28.607761, 'museum', qingyunpu),
      point('八大山人真迹馆', 115.911888, 28.608788, 'art_gallery', qingyunpu),
      point('程允贤雕塑艺术馆', 115.914259, 28.604163, 'art_gallery', qingyunpu),
      point('八大山人梅湖景区·南昌花博园', 115.915439, 28.604332, 'park', qingyunpu)
    ]
  },
  yaohu: {
    center: point('瑶湖森林公园', 116.035457, 28.675721, 'park', yaohu),
    stops: [
      point('瑶湖体育场', 116.031992, 28.685477, 'sports_centre', yaohu),
      point('瑶湖体育馆', 116.032276, 28.682903, 'sports_centre', yaohu),
      point('瑶湖国际水上运动中心', 116.034100, 28.661356, 'water_park', '14-13472-6829')
    ]
  },
  aixihu: {
    center: point('艾溪湖国家湿地公园', 115.985509, 28.693082, 'park', aixi),
    stops: [
      point('艾溪湖美书馆', 115.989463, 28.699632, 'library', aixi),
      point('艾溪湖森林湿地公园停车场', 115.990439, 28.714203, 'parking', '14-13470-6826')
    ]
  },
  xianghu: {
    center: point('象湖湿地公园', 115.883768, 28.628316, 'park', '14-13465-6831'),
    stops: [
      point('象湖万寿宫', 115.889368, 28.628424, 'park', xianghu),
      point('新豫章十景·象湖仙踪', 115.889754, 28.628363, 'attraction', xianghu),
      point('象湖景·北湖虹霞', 115.891707, 28.637756, 'attraction', '14-13466-6830'),
      point('象湖南湿地公园（大象湖景区湿地公园三期）', 115.873699, 28.612226, 'park', '14-13465-6832')
    ]
  }
}
