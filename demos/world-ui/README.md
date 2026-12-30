# 世界空间 UI · 单项用例

使用包含 [cocos/cocos4#562](https://github.com/cocos/cocos4/pull/562) 的引擎。每个场景都有自己的透视相机，可从 Creator 直接打开，也可从原有 TestList 进入。每个例子只检查一个目标。无需先运行其他场景。

## 复用同一套场景

| 构建方式 | `engineModulesConfigKey` | 世界 UI 模块 |
|---|---|---|
| Direct，常规自动化 | `migrationsConfig`，默认可省略 | `world-ui` |
| RT，本地对照 | `worldUIRT` | `world-ui` 和 `world-ui-rt` |

在构建面板中选择 **World UI RT**，或在第二份构建参数中指定 `"engineModulesConfigKey": "worldUIRT"`。保持相同管线、场景和分辨率。分别指定输出目录。避免在构建参数中重复指定 `includeModules` 或覆盖后端宏。切换后端需要重新构建。

沿用项目 960 × 640 设计分辨率和横屏方向。[自动化脚本](../../assets/auto-test-case/dynamic/ui/world-ui.test.ts) 使用原有 `automation-framework`，每个场景仅在[列表](../../assets/auto-test-config.json)中登记一次。截图名中的 `direct` 和 `rt` 来自面板实际使用的材质。对比前先核对该标识。

## 场景

| 用例 | 操作 | 判定 |
|---|---|---|
| 01 [倾斜面板点击](../../assets/cases/ui/26.world-ui/WorldPanel.scene) | 点击倾斜面板上的按钮 | 一次点击只增加一次计数 |
| 02 [拖动坐标](../../assets/cases/ui/26.world-ui/WorldControls.scene) | 拖动滑块经过 −120、−240、0、120、240 | 滑块中心跟随触点。各位置的局部 X 误差小于 1，含两端之间的刻度 |
| 03 [内容更新](../../assets/cases/ui/26.world-ui/WorldRefresh.scene) | 按下方的三个按钮，顺序见下表 | 区分普通 UI 改动和外部像素上传 |
| 04 [双相机分屏](../../assets/cases/ui/26.world-ui/WorldCameras.scene) | 左右各点一次同一个按钮 | 左侧正视，右侧斜视。两侧计数同步从 00 到 01 再到 02 |
| 05 [根边界裁剪](../../assets/cases/ui/26.world-ui/CanvasBounds.scene) | 展开 Canvas 后点击绿色按钮 | 宽 400 时按钮被裁掉且不能点击，宽 640 时可见可点击 |
| 06 [远近采样](../../assets/cases/ui/26.world-ui/WorldPanelComparison.scene) | 比较左右两块同尺寸的面板 | 同一组文字和 37 条细线在不同距离下投影大小不同。人工对比相同视口下的线缝和字缘 |
| 07 [半透明混合](../../assets/cases/ui/26.world-ui/HarborGlass.scene) | 点击面板切换观察位置 | 正视看混色，侧视看玻璃、UI、玻璃的空间层次。透明区域能看到海面和天空 |
| 08 [深度遮挡](../../assets/cases/ui/26.world-ui/WorldDepth.scene) | 点击下方按钮让立方体从面板后方穿到前方 | 色条从完整变为局部遮挡，再显示完整的前景立方体 |
| 09 [布局重排](../../assets/cases/ui/26.world-ui/WorldLayout.scene) | 收窄面板再展开，宽度 536 → 372 → 536 | 背景自动跟随根宽度，网格左右各留 28，6 张卡片按三列、两列、三列重排 |
| 10 [滚动接管](../../assets/cases/ui/26.world-ui/WorldScroll.scene) | 短按第 1 项，再从第 3 项向上拖动 | 列表发生滚动，点击次数保持 1 |
| 11 [嵌套遮罩](../../assets/cases/ui/26.world-ui/WorldMask.scene) | 点中间及边角，再反向椭圆并重复 | 中心与角落的可点击范围互换。外层矩形始终生效 |
| 12 [跨面板移挂](../../assets/cases/ui/26.world-ui/WorldDynamic.scene) | 点击橙色按钮移到 B，再点击返回 A | 同一个按钮跟随父节点的朝向改变，旧面板无残影，重新点击仍生效 |
| 13 [屏幕按钮与世界按钮共存](../../assets/cases/ui/26.world-ui/WorldHUD.scene) | 运行时先点橙色屏幕按钮与绿色世界按钮重叠处，再点露出的绿色区域 | 第一次只有屏幕计数增加，第二次只有世界计数增加 |

## 第 03 例的预期差异

A 改精灵颜色，B 原地更新已有纹理。三个操作按钮在独立的世界 Canvas 上，避免点击让 A 或 B 一起刷新。

| 顺序 | Direct | RT |
|---|---|---|
| 修改文字 | 两侧计数均为 01 | 两侧计数均为 01 |
| 两侧改色 | 两侧立即变橙 | A 变橙，B 仍为青色 |
| 刷新 B | 两侧保持橙色 | `markWorldDirty()` 使 B 变橙 |

两侧改色后先不要修改文字。文字变化也会触发 B 重绘。

自动化用例从屏幕坐标注入触摸事件。组件状态用断言核对，画质、混合、遮挡和最终纹理颜色还需看截图。场景内没有共享导航。只有第 13 例添加了用于拦截点击的屏幕按钮。
