# 绍兴大学南山校区

这份地图供浏览和项目演示。3D 模型与 2.5D 手绘图共用一套南山校区布局。项目内保留可编辑的建筑、路段和场地几何，参考图和第三方瓦片只用于观察。

![南山校区 3D 与 2.5D 预览](preview.jpg)

交互与模型检查结果见[验证记录](verification.md)。

## 先看这几处

- 在 3D 的“视角”里选“南山正门”，可以看到 1 号楼的两翼弧廊、七跨入口、校名和后方的财贞楼。选择“体育中心”看田径场和看台，选择“屋顶球场”看上下层场地。关闭“楼名标注”可看完整外观。
- 八栋重点楼可在“查看建筑外观”和“查看模拟楼层”之间切换。设备读数和室内房间沿用演示数据，外观层数与演示层数可能不同。例如南山分馆位于 13 号楼一、二层，演示楼层显示的是原业务对象。
- 在手绘图搜索“13号楼”和“13幢”，分别打开西教学区的图书馆南山分馆和南侧秀松书院。可点击楼体、查看介绍、规划步行路线，并从顶部切到 3D 查看同一地点。两种地图放大后均可看到具体楼号，3D 标注会避让遮挡。
- 外围街坊、停车区、车辆和支路是示意背景。3D 通过“周边街区”控制显隐。手绘“校园周边”保留项目原有的三个校外示意地点，不新增商户、公共服务或接驳站点。

## 依据和精度

|范围|参考材料|采用的内容和局限|
|---|---|---|
|校界与主要道路|[规划调整公示](https://td.sx.gov.cn/art/2023/3/24/art_1228967959_58874880.html)、[2023 迎新导览](https://www.shaoxing.com.cn/yuanchuang/p/3063911.html)、[2025 迎新](https://www.shaoxing.com.cn/p/3359116.html)、[2026 迎新图转载](https://www.e0575.cn/read.php?tid=11893022)、[高德地图](https://www.amap.com/ssr/search/poi_detail?id=B0FFGY7IFL)|对照道路交点、建筑群、南北水系、田径场和书院区目视配准。小径、支路宽度、桥梁位置和坡度为近似值。|
|入口与教学区|[校方校园风貌](https://www.usx.edu.cn/xwzx/sdxy.htm)、[正门及教学区航拍](https://www.usx.edu.cn/info/1566/56268.htm)、[校园照片](https://www.usx.edu.cn/info/1884/59120.htm)|弧形楼体、门廊、财贞楼折角坡顶和白色竖肋、综合实验教学楼的玻璃竖带。校名为手工笔画建模。部分楼的背立面、窗格、屋顶设施和高度按同组建筑推估，尤其是 7 号、13 号楼缺少清晰的近景资料。|
|体育区|[学校体育中心照片](https://www.usx.edu.cn/info/1566/49006.htm)、[场地航拍](https://www.shaoxing.com.cn/p/3268893.html)|田径场、蓝色看台、两侧台阶和分层运动平台。四片篮球场的长轴与两片网球场、两片小足球场的长轴垂直。场线和场地尺寸为建模近似。|
|生活区和服务|[公寓照片](https://ste.usx.edu.cn/info/1346/10867.htm)、[食堂](https://hqglc.usx.edu.cn/yszxkstd/cyfw.htm)、[快递](https://hqglc.usx.edu.cn/yszxkstd/kdfw.htm)、[超市](https://hqglc.usx.edu.cn/yszxkstd/smfw.htm)、[分馆开放信息](https://lib.usx.edu.cn/bggk/kfsj.htm)|公寓分组、编号和就近入口。超市入口指向 7 幢，说明中提示 13 幢也有超市。快递点按 12 幢架空层南侧标示。正门停靠点仅为示意集合点，校车班次和实际上车地点以校方为准。|
|湖岸和山林|[柳岸](https://www.usx.edu.cn/info/1566/57389.htm)、[方亭和瀑布](https://www.usx.edu.cn/info/1566/57387.htm)|垂柳、木栈道、水上方亭、踏步石、花筏与岩壁。植栽、山路、叠石和局部景物按照片推估位置，山径未纳入导航。|
|全景参考|[用户提供的公开全景](https://www.720yun.com/t/62vkuliwOiy?scene_id=37854448)、[另一处全景](https://www.720yun.com/vr/1a9jtpknua3)|仅观察可公开预览部分。旧全景辅助辨认空间关系，新楼位置优先核对较新的导览和公示。未使用第三方工程、付费内容或全景贴图。|

地物以校园局部坐标表示，未绑定 GPS 或进行逐栋实测。图上路线为示意步行网，比例尺随轴测投影和缩放变化，路程按局部平面估算。精确工程、实地导航和楼层用途需另核对校方测绘资料、开放安排与现场标识。

## 修改布局

1. 在 [buildings.js](../../src/views/campus/nanshan/buildings.js) 按局部米制修改长轴、进深、朝向、层高及底高。原点在寅初路与元培南路交叉口，X 向东，Z 向南。1 米约为 0.79 个地图单位，换算由 `point()` 完成。一个编号可对应若干翼楼、门廊和连廊。
2. 在 [layout.js](../../src/views/campus/nanshan/layout.js) 维护校界、道路和水体，在 [directory.js](../../src/views/campus/nanshan/directory.js) 维护楼号、搜索名和门前步行节点。楼体中心、标签位置及路线停靠点各有用途。
3. [grounds.js](../../src/views/campus/nanshan/grounds.js) 管理场地、运动平台、球场和桥梁，[garden.js](../../src/views/campus/nanshan/garden.js) 管理湖岸和山径，[neighborhood.js](../../src/views/campus/nanshan/neighborhood.js) 管理校外示意环境。各视角在 [views.js](../../src/views/campus/nanshan/views.js)。
4. [手绘入口](../../src/views/campus/nanshan-details.vue) 负责 SVG 分层，三维造型位于 [Blender 生成脚本](../../blender-workflow/scripts/)。改变三维布局后按[制作说明](../../blender-workflow/README.md)重建、检查、比对模型库并运行回归测试。保留 `nanshan.glb` 给其他校区使用。
