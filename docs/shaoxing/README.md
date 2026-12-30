# 绍兴三维地图

在地图左上角选择「城市巡游」可进入[水城绍兴三维演示大屏](http://127.0.0.1:5173/#/shaoxing/show)。[放映与配置说明](EXHIBITION.md)涵盖行车、鲁迅故里、八字桥、数据主题和讲解。

本地服务启动时可打开 [全市地图](http://127.0.0.1:5173/#/shaoxing)。项目首页也进入地图。原[智慧园区](http://127.0.0.1:5173/#/campus)与[驾驶舱](http://127.0.0.1:5173/#/overview)保留。

![绍兴市域地形、区县和漫游入口](city-walk.jpg)

## 查看方法

- 在下方选择区县，或搜索鲁迅中路、金柯桥大道、八字桥直街、绍兴北站等名称。道路以红线高亮。右侧“图层”可切换道路、街坊、区县与景点。左键旋转，右键平移，滚轮缩放。手机可用双指移动和缩放。
- 点景区标记、列表卡片或放大后的景区模型，直接从第一人称开始游览。17 个景区共有 71 个步行位置。底栏可换位置，点左上角地点名可查看资料与精度。点“退出漫游”或按 Esc 可转到近景观察和测距，再点“全景”查看周围街区。“全市地图”返回原来的地图位置。
- 用 WASD、方向键或左下摇杆移动，拖动画面环顾，Shift 快走，Q 和 E 转向，R 返回入口。默认眼高 1.62 米。C 切换第一、第三人称。第三人称沿用南山校区角色和换装，可按 F 打招呼。点小地图面向正北。
- 在全市地图点“城市漫游”从鲁迅中路开始游览，或先搜路名再点“街道漫游”。缩近地图或选择区县后，入口按附近街道定位。973 个道路名称或编号各自取一段代表路段，局部范围约 640 米见方。街景道路和建筑轮廓参考市域数据，地面做了平整处理，立面、设施、树木、车道和楼高有推定。步行到模型边界后需切换地点，不能连续走遍全市。
- 以[下白线](http://127.0.0.1:5173/#/shaoxing?year=2026&street=下白线)为例，点头像可选漫游角色、服装和配饰。点“退出漫游”后用“街区鸟瞰”“沿街低空”“道路侧面”查看街巷。在导览里选择“在市域地图查看周边”会定位到这段街道。
- 右上切换白天或夜晚、晴雨雾和图层。底部可以切换旋转与平移、选视角、巡览、环绕、返回全景和暂停动效。市域巡览按当前区县范围依次看景区，进入景区后巡览该处各个机位。市域近距离最多同时装入四个景区。
- 景区的“测距”支持在模型表面选两点，显示三维直线距离。隔水选点时留意是否点到了远处的墙面。该值量取的是模型几何，不能用于认定现场尺寸。
- “实景全景”打开原作者的 720 云机位。全景与三维模型的拍摄日期、机位和可见范围有差异。当前页面的缩略图由三维模型渲染生成。网页的本地地图层无需访问第三方瓦片服务，全景和参考链接需要联网。
- 可编辑工程为 [绍兴市域和景区](../../blender-workflow/scenes/shaoxing_v1798524460220228500.blend)。在 Blender 顶部场景选择器切换“00 绍兴市域”与 17 个景区。每处以米为单位，按建筑、河道或景物拆分为网格组，部分构件合在同一网格，可在编辑模式选取连通区域。市域场景按坐标引用相同的景区集合。第 1、2、3 帧为正面、背面和高处检查机位。工程保留景区主体网格与顶点色。网页运行时的动态路名、书法贴图、水面倒影、树叶、天气、漫游、外围街区和校园业务界面不写入 Blender。

![17 个景区的步行入口](walk-entrances.jpg)

## 覆盖与精度

市域覆盖越城、柯桥、上虞、诸暨、嵊州、新昌。地形网格步长 375 米，全市网页保留起伏并对山地做了纵向夸张，Blender 使用采样高程。底图经纬度通过局部平面近似换算，原点为东经 120.6°、北纬 29.8°。公开边界坐标经过近似偏移校正。边界仅供本地展示，不作测绘、导航或权属依据。

| 区县 | 独立模型 |
| --- | --- |
| 越城区 | 鲁迅故里、八字桥、沈园、东湖、大禹陵、书圣故里、西小路古街 |
| 柯桥区 | 柯桥古镇、安昌古镇、兰亭、羊山石城、绍兴古纤道、柯岩风景区 |
| 上虞区 | 曹娥庙 |
| 诸暨市 | 西施故里 |
| 嵊州市 | 越剧小镇 |
| 新昌县 | 新昌大佛寺 |

每处独立模型表现核心建筑或代表河段。景区页面逐项注明已采用的尺寸与推定部分。古镇未沿整条老街逐户复原。单点全景无法提供遮挡面、屋后结构、全部楼高和准确的地面控制点，仍需要同一坐标基准下的实测平面、立面、标高或配准点云，才可逐栋验证 1∶1。

| 地点 | 已有尺度或定位依据 | 推定部分 |
| --- | --- | --- |
| 鲁迅故里 | 百草园、周家新台门、鲁迅祖居、三味书屋等分别参考地理点位。按文保资料处理进数和朝向 | 门窗细节、檐高、周边民居及部分院落进深 |
| 八字桥 | 主孔净跨 4.5 米、净高 4 米、桥宽 3.2 米。模型用射线复核这些尺寸 | 辅助孔、局部踏步、河岸民居 |
| 柯桥古镇 | 融光桥净跨 9.8 米、永丰桥长 12.8 米。交叉口和走向参考运河线形 | 沿街建筑及河岸宽度 |
| 安昌古镇 | 东市街河道走向、参考全景中的水阁桥与滨河廊屋 | 桥梁和店面尺度、局部间距 |
| 新昌大佛寺 | 参考[绍兴市文物局石弥勒照片和数据](https://sxwg.sx.gov.cn/art/2024/5/7/art_1651026_59015937.html)，佛座高 1.91 米、佛身高 13.74 米、头高 4.87 米、口阔 1.28 米、两膝间 10.61 米 | 五重檐楼阁进深、佛像轮廓、岩壁和院落等仍为推定 |
| 兰亭、东湖、西小路 | 御碑高 6.8 米宽 2.6 米、陶公洞崖壁高约 47 米、谢公桥长 30.6 米净跨 7.4 米 | 景点间距、岩壁与建筑细部 |
| 其他景区 | 公开地名、景点资料、地理位置和可见外形 | 未获得完整测绘的平面、立面与高度 |

地图含 35,501 段道路或轨道线、973 种道路名称或编号、3,511 个水面多边形、1,554 段河渠。线段数含切片和分段，同名道路可能有多条。车站等点位仅供定位，不表示运营状态。普通建筑含 3,346 份公开轮廓记录及 58,105 个按地类生成的示意位置。显示时会剔除占用景区的位置。轮廓数据不完整，楼高含默认值，未覆盖的地块可能留空。

网页的普通街道向外展示约 4.48 千米见方的地形和路网，步行与测距仍限于中心街区。市域放大和街道使用同一份林地、农田、草地及湿地数据。缺少地类标注时，参考邻近路网密度区分城镇与乡野。田埂、树丛、补充的院落和店面、停放的车辆及其他街道设施为程序生成的场景示意，不能据此认定真实地块边界、商户或停车位置。

## 资料和来源

- 用户提供的[绍兴地图](https://chl.cn/ditu/?sw=496)、[街景地图](https://street.456ss.com/jiejing/c-90.html)、闪念无极的[《浙江绍兴掠影720VR全景》](https://www.720yun.com/t/53akuypyd2h?scene_id=128959986)。全景作品中的 16 个机位以原站链接提供。八字桥未在该作品中找到独立机位。
- 行政轮廓来自[阿里云 DataV 区划数据](https://geo.datav.aliyun.com/areas_v3/bound/330600_full.json)。高程来自 [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) 的 Terrarium 栅格。
- 路网、水面、铁路、建筑和用地信息来自 [OpenFreeMap](https://openfreemap.org/) 提供的 [OpenMapTiles](https://openmaptiles.org/) 格式数据。© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)。衍生矢量数据按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供，见 public/shaoxing 及数据脚本。市域采用 12 级瓦片，局部城区补充 14 级。新昌大佛寺、越剧小镇和古纤道另参考 360 地图景区点近似校正，未将摄影点当作建筑控制点。
- 绍兴市文旅局[绍兴鲁迅故居](https://sxwg.sx.gov.cn/art/2020/7/24/art_1651021_34350345.html)与[绍兴古桥群](https://sxwg.sx.gov.cn/art/2020/7/22/art_1651021_34350340.html)，以及[鲁迅纪念馆街区资料](http://sxlxmuseum.com/info/1033/1189.htm)。
- 绍兴文旅集团的[兰亭](https://www.shaoxingtour.cn/rwjq/ltjq.htm)、[东湖](https://www.shaoxingtour.cn/rwjq/dhjq.htm)、[沈园](https://www.shaoxingtour.cn/rwjq/lxgl_syjq/syjd.htm)、[大禹陵](https://www.shaoxingtour.cn/rwjq/dyljq.htm)和[书圣故里](https://www.shaoxingtour.cn/rwjq/ssgl.htm)，[柯桥区政府柯岩资料](https://www.kq.gov.cn/art/2019/11/25/art_1504948_40488782.html)。
- [融光桥](https://baijiahao.baidu.com/s?id=1693011203720860470)、[永丰桥](https://baijiahao.baidu.com/s?id=1692909087882158882)、[水阁桥](https://baijiahao.baidu.com/s?id=1686153182153339647)、[谢公桥](https://c.m.163.com/news/a/L5M9JGVV0530MKMJ.html)的公开图文资料。

## 工程维护

运行网页沿用根目录 npm 脚本。静态数据已生成，启动时不用重新下载。模型源码位于 src/views/shaoxing/models。相机在各模块的 views 列表中定义，地点、朝向、实景链接与说明在 places.js 中维护。

需要重新获取地理数据时，根目录用 Python 安装 numpy、Pillow、shapely、mapbox-vector-tile。本次使用 Python 3.14，依赖版本分别为 2.6.0、13.0.0、2.2.0、2.3.0。系统需可调用 curl。原始瓦片缓存位于 artifacts/shaoxing，在线上游更新后重新获取的数据可能不同。仅改建筑时可复用地理数据和已有 print.png。

`scripts/shaoxing-cover.py` 离线读取 `artifacts/shaoxing/12-*.pbf` 的 landcover 图层，以 16 米像元生成 `public/shaoxing/cover.bin`。使用项目缓存的依赖时，可先在 PowerShell 设置 `$env:PYTHONPATH='artifacts/shaoxing/deps'`。该地类数据沿用上面的 OpenStreetMap 署名和 ODbL 许可。

```powershell
python blender-workflow/scripts/shaoxing/atlas_data.py fetch compile
python blender-workflow/scripts/shaoxing/blocks.py
python scripts/shaoxing-cover.py
node --test tests/*.test.js
npm run build
```

Blender 生成器复用网页几何，向缓存写入每个网格的坐标与颜色。最终工程已打包市域贴图，无需原始瓦片、缓存或外部场景。重建过程走工作流的常规内存和时长保护。单个小样可在 prepare.mjs 后加 bazi。生成后用 check 与 preview 检查新版本。

```powershell
Set-Location blender-workflow
python scripts/workflow.py detect
node scripts/shaoxing/prepare.mjs
python scripts/workflow.py shaoxing
$blend = (Get-Content reports/latest-audit.json -Raw -Encoding UTF8 | ConvertFrom-Json).source
python scripts/workflow.py check --blend $blend --estimate-ram 2.5
python scripts/workflow.py preview --blend $blend --frames 1,2,3 --estimate-ram 2.5 --estimate-disk 0.1
```
