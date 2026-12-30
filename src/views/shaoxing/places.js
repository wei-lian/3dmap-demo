// WGS84 anchors. Model coordinates are local metres, city coordinates are km.
export const districts = [
  ['越城区',120.58,30.002],['柯桥区',120.474,30.077],['上虞区',120.868,30.018],
  ['诸暨市',120.235,29.71],['嵊州市',120.821,29.586],['新昌县',120.899,29.501]
].map(([name,lon,lat])=>({name,lon,lat}))

// Scenes in 闪念无极《浙江绍兴掠影720VR全景》, linked to the original player.
export const panoramas = [
  ['鸟瞰绍兴',128959986],['鲁迅故里',128960045],['安昌古镇',128960048],['柯桥古镇',128960049],
  ['西小路古街',128960047],['羊山石城',128960052],['沈园',128960046],['石舍玄武岩',128960053],
  ['轻纺城体育中心',128967634],['绍兴古纤道',128970544],['绍兴城市风光',128960051],['畅游石境',128960050],
  ['羊山攀岩中心',128969426],['古纤道另一侧',128962792],['梅山景区',128964191],['安昌魅夜',128962793]
].map(([name,id])=>({name,id,href:'https://www.720yun.com/t/53akuypyd2h?scene_id='+id}))

export const places = [
  ['luxun','鲁迅故里',0,120.5815,29.99488,'百草园、周家新台门与三味书屋分列鲁迅中路两侧。','按院落定位与文保资料布置，开间、树木及立面有推定。',[1]],
  ['keqiao','柯桥古镇',1,120.470041,30.07152,'在三桥四水之间，看融光桥的石级和桥下纤道。','融光桥净跨 9.8 米，永丰桥长 12.8 米。沿河建筑为推定。',[3]],
  ['anchang','安昌古镇',1,120.486969,30.140314,'沿东市街的廊檐，走近水阁桥、腊味摊和晒酱场。','按街景还原局部河街，桥与沿街铺面的尺寸为推定。',[2,15]],
  ['bazi','八字桥',0,120.58756,30.00242,'三河交汇处的石梁桥，四条桥坡分向两岸街巷。','主孔净跨 4.5 米，净高 4 米，桥宽 3.2 米。周围民居为推定。'],
  ['shenyuan','沈园',0,120.586216,29.992942,'沿葫芦池看荷池水榭和刻有《钗头凤》的残墙。','依据景点与全景重构局部园景，水岸和建筑尺寸为推定。',[6]],
  ['lanting','兰亭',1,120.495665,29.92974,'从曲水流觞处望向御碑亭和鹅池。','御碑高 6.8 米、宽 2.6 米。园内各景的间距为推定。'],
  ['donghu','东湖',0,120.628166,30.00055,'沿着峭壁看陶公洞、仙桃洞和秦桥。','陶公洞所在崖壁从水面到山顶约 47 米，岩面为推定。'],
  ['dayu','大禹陵',0,120.610115,29.966172,'在会稽山下看重檐享殿和南北配殿。','参考文物建筑开间布置，殿宇高度与场地尺寸为推定。'],
  ['shusheng','书圣故里',0,120.58224,30.0103,'穿过题扇桥，沿河埠看老街与深巷。','依据桥型和街巷关系重构局部，尺寸为推定。'],
  ['xishi','西施故里',3,120.23563,29.701911,'在浣纱江畔看西施殿与滨水廊亭。','重点殿宇与江岸为局部推定。'],
  ['dafu','新昌大佛寺',5,120.891122,29.494837,'沿石阶进入五重檐佛阁，近观石弥勒与圆光。','石弥勒佛身高 13.74 米、佛座高 1.91 米。立面、洞窟与周边建筑有推定。'],
  ['caoe','曹娥庙',2,120.867248,29.994303,'沿院落中轴观赏戏台与正殿。','庙院仅选取核心建筑，间距和立面为推定。'],
  ['yueju','越剧小镇',4,120.780406,29.522820,'从澄潭江畔的水街望向临水戏台。','以施家岙景区为区域参考，戏台位置和建筑形制为推定。'],
  ['xixiao','西小路古街',0,120.56951,30.01011,'沿老街水岸看石桥和白墙黛瓦的民居。','谢公桥长 30.6 米，净跨 7.4 米。民居与河岸细部为推定。',[4]],
  ['yangshan','羊山石城',1,120.54079,30.11556,'从水面看采石遗迹和陡峭的石峰。','岩石轮廓和相对距离为推定。',[5,11,12]],
  ['qian','绍兴古纤道',1,120.43944,30.089369,'石板铺就的纤道从运河水面伸向远岸。','选取代表性河段，桥位与水面范围为推定。',[9,13]],
  ['keyan','柯岩风景区',1,120.475398,30.049533,'在石景间近看天工大佛与云骨。','石刻和景石依外形特征重构，未作逐面测量。']
].map(([id,name,area,lon,lat,description,precision,pano=[]])=>({
  id,name,area:districts[area].name,lon,lat,description,precision,pano:pano.map(i=>panoramas[i]),
  // River tangent inferred from OSM. The two old-city models already include their rotation.
  yaw:({keqiao:-.514,anchang:-.29,xixiao:-.074,qian:-.603})[id]||0
}))
export const campus={name:'绍兴大学',lon:120.566438,lat:29.981531,id:'campus',area:'越城区'}
export const project = ({lon,lat}) => [(lon-120.6)*96.7,(29.8-lat)*110.85]

// Only construct the selected site. No city-scale batch of detailed meshes on the GPU.
export async function modelFor(id) {
  if (['luxun','bazi'].includes(id)) {
    const m=await import('./models/old-city.js')
    return {root:m.buildOldCity(id), views:m.oldViews[id]}
  }
  if (['keqiao','anchang','xixiao'].includes(id)) {
    const m=await import('./models/towns.js')
    return {root:m.buildTown(id), views:m.townViews[id]}
  }
  const m=await import('./models/gardens.js')
  return {root:m.buildGarden(id), views:m.gardenViews[id]}
}
