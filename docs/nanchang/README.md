# 南昌地图数据与精度

## 地面道路

`public/nanchang/city.json` 的道路和名称来自 [OpenFreeMap](https://openfreemap.org/) 提供的 [OpenStreetMap 贡献者数据](https://www.openstreetmap.org/copyright)。编译时使用 WGS84 经纬度转换到南昌局部米制坐标。数据不用于导航或测绘。

道路编译排除标记为 `brunnel=tunnel` 或 `layer<0` 的地下路段。道路名称图层未提供完整层级信息，编译器使用同瓦片的地下道路几何裁剪名称线。地面道路原始中心线保留，滕王阁模型覆盖的局部地表道路通过模型投影裁剪，避免道路穿过台座、台阶与侧翼。

## 建筑与街坊

`buildings.json` 为公开建筑轮廓，`blocks.bin` 是依据公开土地利用范围生成的示意街坊。生成器避让已知道路、建筑、水域与水道。示意街坊不代表实际逐栋位置。滕王阁的地理参考点来自 OSM，模型尺寸、朝向及外观仍需测绘资料校准。

## 更新

在工作区根目录运行以下 PowerShell 命令，可以仅更新道路和名称，并同步重建示意街坊。完整矢量编译也会排除地下道路。

```powershell
$env:PYTHONPATH = (Resolve-Path artifacts/shaoxing/deps).Path
python scripts/nanchang/vectors.py surface-roads
python scripts/nanchang/blocks.py
```

编译器优先使用 `artifacts/nanchang` 中的瓦片缓存。缓存缺失时会从 OpenFreeMap 获取瓦片。
