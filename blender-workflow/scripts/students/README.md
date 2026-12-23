# 校园成人角色生成器

六个成人角色使用同一套绑定与动作规则，分别设置体型、身高、五官和发型。每个母版带三套服装和三件可选配饰。网页读取母版后按选择装配，导出的 GLB 只包含需要的部件。批量使用请优先从网页“选择漫游角色”中的“导出模型”保存，服装、配饰和动作均可单独使用。

## 重建母版

从 `blender-workflow/` 目录运行。本生成器使用 Python、NumPy 和 Pillow，不启动 Blender。已用 Python 3.14.5、NumPy 2.5.5 和 Pillow 13.0.0 生成和复验。先在独立目录检查文件，省略 `--out` 会写入网页资源目录。

```powershell
python scripts/students/generate.py --fetch --out caches/student-preview
python scripts/students/generate.py --only yan --out caches/student-check
```

- `--fetch` 仅补齐缺失的数据文件。默认缓存为 `caches/student-hm08/`，也可用 `--source` 指定。每次生成先根据 [sources.json](sources.json) 校验 39 个文件的 SHA-256。缓存齐全时可离线运行。校验失败会报错并保留已有文件。
- [profiles.py](profiles.py) 定义人物和服装。可用 `--only yan he` 只生成许言、苏禾，其余键为 `chuan`、`qing`、`chen` 和 `yue`。修改默认造型、身高或名称时同步检查 [网页名册](../../../src/views/campus/people/roster.js)、头像和试衣预览。
- [sources.py](sources.py) 读取固定版本的网格、形体变形、服饰映射和蒙皮权重。[fit.py](fit.py) 处理发型和袖口，[tailoring.py](tailoring.py) 生成皮肤和衣物贴图，[textiles.py](textiles.py) 在各自衣料上烘焙细格、水波和人字纹，用第二套 UV、切线和独立法线图表现织线。眼镜、耳机和挂绳证分别见 [accessories.py](accessories.py) 与 [lanyard.py](lanyard.py)。人物仅输出着装需要的表面。
- [rig.py](rig.py) 和 [motion.py](motion.py) 定义 49 个关节，包含左右手各 5 指、每指 3 节。动作包含 Idle、Walk、Wave、Run 和 Bow，另有 Blink 眨眼通道。步行动作每秒一个完整循环，前进距离由场景按步幅驱动。实际身高、眼高和动作应随人物而变化。
- [glb.py](glb.py) 写出自包含的 GLB 2.0，单位为米。母版中的备用部件位于默认场景外。网页 [costume.js](../../../src/views/campus/people/costume.js) 根据选项重新打包组件和贴图。若需另行编辑，可在 Blender 导入网页导出的单套 GLB。蓝鲸为独立的分件动画工程，使用 `python scripts/workflow.py campus-sample --mascot` 受保护入口。

### 数据与许可

人物基础数据来自 [MakeHuman HM08](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482) 及 [MakeHuman 系统素材包](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html)，使用 CC0 授权的模型、目标形态、骨骼数据、服饰、发型和材质。路径、提交版本和文件摘要均在锁定清单内。生成器只读取素材数据。网页打包不需要联网访问素材站点。公司品牌形象的权利归原权利人。

### 更新网页前检查

在正面、侧面、背面和行走转折处检查手指、袖口、脖颈、发际线、发梢、鞋底和支撑脚。验证 GLB 后将已确认的母版更新到 [网页角色资源](../../../src/views/campus/assets/students/)。从仓库根目录运行 `node --test tests/campus-characters.test.js`、`node --test tests/campus-roam.test.js` 和 `npm run build`，复查预览、行走、换装和导出文件。
