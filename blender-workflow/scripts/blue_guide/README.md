# 小蓝鲸角色与陆游校园版

## 造型依据

小蓝鲸采用用户确认的[原立绘](../../assets/blue-guide/reference.png)。只有一张 111 × 132 像素图片，发束内侧、背面、配件厚度和被挡住的部位按可见轮廓推定。陆游是另一个独立角色。用户提供的蓝灰长衫暗纹近景用于确定布料细节的清晰程度。三维角色的素材权利归各自原权利人。

## 设定图和 Blender 工程

- [四面正交图](../../assets/blue-guide/01-turnaround_v005.png) 和 [转面与表情图](../../assets/blue-guide/02-character_v005.png) 保留原立绘的素色衣裙。四个表情只出现在设定图，眼、口表情部位以外共用同一套形体。设定图由正交渲染生成，与模型共用造型参数。
- [白模](../../scenes/blue-guide-clay_v003.blend)、[织纹材质](../../scenes/blue-guide-paint_v004.blend)、[织纹绑定](../../scenes/blue-guide-rig_v004.blend) 分开保存。v003 的素色贴图不适用 v004 的 UV。材质和绑定工程内嵌颜色图和表面图，无须另外找贴图。
- 绑定工程在大纲里展开 **00 Rigify**，选择 **Blue Guide | Rigify**，按 Ctrl + Tab 切到姿态模式。默认是 FK。**Digits** 控制整指，**Finger joints** 控制指节，**Hair and hem** 控制发尾和裙摆。测试姿势渲染后恢复自然 A-Pose，不保留正式动作、表情控制或关键帧。

### 复核或重建

遵守 [制作规则](../../AGENTS.md)。从 `blender-workflow/` 执行保护入口。静态阶段逐个运行，确认上一步报告和图像后再进入下一步。工作流将哈希匹配的原工程和预览用作缓存。

```powershell
python scripts/workflow.py detect
python scripts/workflow.py campus-sample --mascot --study clay
python scripts/workflow.py campus-sample --mascot --study paint
python scripts/workflow.py campus-sample --mascot --study rig
```

需要重制设定图时，先在 `blender-workflow/scripts/` 下运行 `python -m blue_guide.sheets`。该步骤需要 NumPy、Pillow、仓库的 Three.js、可供 Node 解析的 Playwright 和 Chromium。可通过 `CHROMIUM_BIN` 指向本机浏览器。中间文件写入 `caches/blue-guide/`，复核后按新版本保留，原图不覆盖。

## 校园动态模型

网页版本另行复用动作和关节。儿童版从蓝帽、圆眼镜和背带裙立绘形体派生，学生与成人版采用不同身高、发型、服装和步幅。三个版本各有三套衣物与可换配饰。衬衫绣五瓣花和水涡，裙摆沿褶缝排列鲸尾与细浪，背带和马甲使用菱格。运动套装使用随腿变形的一体裤装。

1. 动作模板是 `assets/blue-guide/campus-child_v006.glb`、`campus-student_v002.glb` 和 `campus-adult_v003.glb`，读取前校验 SHA-256。对应动态工程使用受保护的 `campus-sample --mascot --form child`、`student`、`adult` 分次制作。模板尚未包含网页最终织纹、袖子和运动装修形。
2. 在 `blender-workflow/scripts/` 中用 Python、NumPy、Pillow 执行 `python -m blue_guide.wardrobe` 和 `python -m blue_guide.campus`。学生、成人候选输出至 `caches/textiles/`，儿童候选输出至 `caches/blue-guide/campus/`。使用 `wardrobe.py`、`drape.py` 和 `tracksuit.py` 处理接缝、切线、衣物逐圈变形与权重。
3. 同目录下执行 `python campus_scholar.py "用户提供的陆游目录/luyou.glb"` 可重建陆游的校园候选文件。校验来源摘要后只派生贴图，保留原骨架、表情、持书造型和四段动作。不会执行附件程序。陆游展示高度按含竹笠约 1.55 米设置，导出保留原模型比例。
4. 复核日夜光照、正侧背、抬腿、转身、鞠躬或点头、换装和实际导出文件后，再更新网页对应的 `*-kit.glb`。角色选择器可导出当前着装及含清单的整组 ZIP，无需重新生成 Blender 工程。
