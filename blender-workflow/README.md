# 可复用 Blender 制作工作流

这里保留智慧园区的可编辑工程、生成脚本和性能检查。用户负责创意与审美，Agent 负责建模、渲染、检查和网页集成。技术测试与校园工程分开保存。

## 交付入口

- 校园人物包括[小蓝鲸可编辑工程](scenes/campus-whale_v004.blend)和[三男三女的生成器与数据说明](scripts/students/README.md)。网页预览和导出入口见[校园漫游说明](../docs/nanshan/README.md)。蓝鲸单体小样经 `python scripts/workflow.py campus-sample --mascot` 生成，使用独立基线，与整校工程分开保存。

- 打开 `scenes/nanshan_vNNN.blend` 查看南山校区，最新通过检查的版本见 [PROGRESS.md](PROGRESS.md)。在时间轴播放 1 至 24 帧查看一秒步行动作。网页里学生沿人行道行走，在转身时锁定支撑脚。
- 南山全景、正门、体育中心、反向鸟瞰、行人正面和背面的相机分别为 Campus、Gate、Sports、Reverse、Street、Promenade。使用顶点色预览或渲染模式可查看材质。Web LOD 集合保存仅供网页远景使用的简化网格，默认隐藏。
- `scenes/street-study_v002.blend` 是南山入口与教学区小样。初始小样 `street-study_v001.blend` 和历版整校工程保留。南山网页模型库为 `../src/views/campus/assets/nanshan-site.glb`，其余五校区沿用原有 `nanshan.glb`。

- `scenes/smoke*.blend`：运行smoke后生成完整、可编辑的三视角测试工程，当前交付版本见PROGRESS.md。
- `PROGRESS.md`：已测结果与后续工作。
- `reports/environment.json`：本机配置与内存/磁盘/GPU快照。
- `reports/runs/<时间>/audit.json`：场景检查、性能和图片路径。
- `reports/runs/<时间>/summary.json`：监控峰值、状态及失败原因。
- `reports/save-latest.json`：交互保存检查。
- `AGENTS.md`：持续生效的制作约定。

## 校园工程的重建和复用

1. 本目录运行 `python scripts/workflow.py detect`。需要已安装的 Blender、系统 Python、Node.js 和上级项目前端依赖。需要试做原型时用 `python scripts/workflow.py campus-sample`。整校装配用 `python scripts/workflow.py campus`，只生成受限的静帧和步行小样。
2. `campus_plan.mjs` 取网页实际路网、地块、坡地、植树和关节位置，生成本次运行的 `plan.json`。`campus_build.py` 先在建模原点导出 GLB，再通过链接网格摆放、保存、重开检查并出图。输入改变则生成递增版本，手调的旧版本不会被覆盖，也不会自动回写生成器。相同输入复用哈希一致的工程和 GLB，超时后可重跑原命令，逐张核验 PNG 补齐缺帧。
3. Web 坐标为 X 向右、Y 向上、Z 沿地图向下。Blender 使用 (X, -Z, Y)，人物面朝局部 +X，住宅门面朝局部 +Z（网页坐标），标准住宅地块为 66 × 38 个地图单位。南山地物使用局部米制，约 0.79 个地图单位对应 1 米。`buildings.js` 统一换算平面位置。人物、树木和街坊原型按南山比例缩放。网页模拟楼层沿用独立演示尺寸，不能用于实地测量。
4. 南山使用 `nanshan_mesh.py` 局部坐标和 `nanshan_architecture.py`、`nanshan_gate.py`、`nanshan_sport.py`、`nanshan_garden.py` 分别生成楼体、正门、运动区及园林。住宅、人物、绿化家具、世界装配等由 `scripts/campus_*.py` 管理。校外示意街坊由网页和工程共用同一地块方案，参考资料与局部坐标见[南山校区说明](../docs/nanshan/README.md)。颜色保存在 `Tint` 顶点色，四种材质分别负责实体、玻璃、发光和楼宇状态。业务看板、室内、天气与远方程序化城区在网页端生成。无外链模型或贴图。
5. 检查 `reports/runs/<时间>/summary.json`、`audit.json` 和 `renders/<版本>/`。核验后将 `audit.json` 中 `kit_path` 指向的模型库与 `../src/views/campus/assets/nanshan-site.glb` 比较 SHA-256。只在内容改变时更新南山专用模型库，保留 `nanshan.glb` 和旧版工程。前端通过资产名复用网格，导出时保留 `asset` 自定义属性、顶点色和材质名。不要把装配场景直接导出覆盖网格库。
6. 在本目录执行 `python -m unittest discover -s tests -v`。从仓库根目录执行 `node --test tests/*.test.js` 与 `npm run build`，并实际查看生产包的网页画面及楼层联动。回退时使用保留的 Blender 版本、对应模型库和相匹配的网页代码。

## 最小使用方式

由Agent从此目录运行 `python scripts/workflow.py detect` 更新环境，然后用 `check --blend <工程>` 检查、`preview --blend <工程> --frames 1,2,3` 预览。完整命令、资源预算和审批边界见AGENTS.md。

脚本使用系统Python标准库和Blender自带bpy，不需要安装pip包。路径可含中文。Blender安装位置变化时先更新config.json。预览保留原工程设置，不兼容时返回错误，由Agent创建预览版本。

交互编辑时运行 scripts/save_hooks.py 或导入并调用 register()，会话内每次保存自动检查。所有正式脚本修改也必须通过受保护入口复验。没有在用户已打开的Blender中自动安装或改动插件；当前后台验证会话已实际测试保存钩子。

未来按实际需要建立 `assets/models`、`assets/materials`、`assets/rigs`、`lighting`、`animation`、`cameras`、`compositing`、`audio`、`caches`，不预造空工具与资产。依赖声明统一放 assets/dependencies.json。首次建立资产时给稳定名称、单位/原点/尺寸、版本、来源/许可、依赖、预览和性能记录。

## 保护范围与限制

GPU统计是系统各适配器的前后分配快照，不是本次进程GPU峰值。核显共享内存不能当成独立显存。CPU路径已实测，EEVEE/GPU加速未实测。修改器、集合实例、GN未在静态检查中展开，不能用基础面数保证复杂场景安全。

全局锁崩溃遗留时不会自动破锁：先核对锁中的PID/启动时间，确认相应进程已退出，才由Agent移除该明确文件。原始素材、旧工程和输出不自动删除。清理候选先核对依赖；缓存输出忽略Git，不等于已经备份。

当前只提供有界预览与检查，长时间正式渲染需用户确认后按具体镜头制定分批任务。不存在后台无限迭代或未授权的全片渲染。
