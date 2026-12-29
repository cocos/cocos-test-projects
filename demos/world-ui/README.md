# 世界空间 UI 测试例

使用包含 [cocos/cocos4#562](https://github.com/cocos/cocos4/pull/562) 的引擎。11 个场景共用同一份[自动化脚本](../../assets/auto-test-case/dynamic/ui/world-ui.test.ts)，在[场景列表](../../assets/auto-test-config.json)中各登记一次。

## 选择后端

| 构建任务 | 功能裁剪配置名 | `engineModulesConfigKey` | 世界 UI 模块 |
|---|---|---|---|
| 常规任务 | 迁移生成的配置 | `migrationsConfig`（默认，可省略参数） | `world-ui` |
| 本地 RT 对照 | World UI RT | `worldUIRT` | `world-ui`、`world-ui-rt` |

1. 用 Creator 打开本仓库根目录，双击 [WorldPanel.scene](../../assets/cases/ui/26.world-ui/WorldPanel.scene)。横屏运行，顶部导航可切换场景。构建时将下表场景都加入构建列表，也可从 TestList 按场景名进入。
2. 常规自动化沿用默认配置，使用 Direct。RT 对照在构建面板选择 **World UI RT**，或在另一份构建参数中指定 `"engineModulesConfigKey": "worldUIRT"`。保持相同的管线、分辨率和场景，使用不同的输出目录。不要在任务参数中再传覆盖模块选择的 `includeModules` 或后端宏。
3. 两种构建共用同一套用例。运行时不能切换后端。若要手动预览 RT，可临时选择对应的功能裁剪配置，完成后切回默认配置。不要提交本机预览状态、引擎路径或构建产物。
4. 项目沿用 960 × 640 设计分辨率。录图请在同平台、同管线和相同窗口大小下比较。自动化根据实际面板材质为截图添加 `direct` 或 `rt` 标识。先确认标识符合本次构建，再看结果。两个后端的采样和边缘细节可能不同。

## 场景与判定

| 场景 | 操作与预期 |
|---|---|
| [WorldPanel](../../assets/cases/ui/26.world-ui/WorldPanel.scene) | 按住后隐藏按钮，取消按压且不再命中。恢复后同一触点 ID 可以再次点击。 |
| [WorldControls](../../assets/cases/ui/26.world-ui/WorldControls.scene) | 在 WORLD 和 SCREEN 之间往返。手动检查翻页、富文本链接、列表接管与越界拖动。 |
| [WorldRefresh](../../assets/cases/ui/26.world-ui/WorldRefresh.scene) | 修改文字、两侧改色、刷新 B。按下文区分两条路径。 |
| [WorldCameras](../../assets/cases/ui/26.world-ui/WorldCameras.scene) | 橙色挡板遮住目标时点击仍计数。调整监视器分辨率，副相机应继续显示内容。 |
| [CanvasBounds](../../assets/cases/ui/26.world-ui/CanvasBounds.scene) | 初始宽 400 时绿色按钮在根矩形外，不显示且不可点击。展开到 640 后显示并可点击。 |
| [WorldPanelComparison](../../assets/cases/ui/26.world-ui/WorldPanelComparison.scene) | 缩窄面板后子 Widget 跟随布局，观察细线采样与半透明叠加。 |
| [HarborGlass](../../assets/cases/ui/26.world-ui/HarborGlass.scene) | 切换正视和侧视，观察天空盒、两层玻璃和中间的世界面板。 |
| [WorldLayout](../../assets/cases/ui/26.world-ui/WorldLayout.scene) | 增加卡片后缩窄容器，检查网格重排、边框及透明度。 |
| [WorldWidgets](../../assets/cases/ui/26.world-ui/WorldWidgets.scene) | 选择 75% 预设，进度条与滑杆同步。反向按钮改变填充方向。 |
| [WorldMask](../../assets/cases/ui/26.world-ui/WorldMask.scene) | 椭圆中心可命中，反向后不可命中。观察各列裁剪边缘。 |
| [WorldDynamic](../../assets/cases/ui/26.world-ui/WorldDynamic.scene) | 徽章在两块面板间移动。销毁后再创建，移动按钮恢复。可手动交换深度和切换 HUD 拦截。 |

## WorldRefresh 的两组截图

A 修改 Sprite 颜色，B 在同一纹理对象上上传像素。控制按钮位于独立 Canvas。两次截图之间不要修改 B 的文字或布局，这些操作本身会触发重绘。

| 步骤 | Direct | RT |
|---|---|---|
| 修改文字 | 两块面板数字同步变化 | 两块面板数字同步变化 |
| 两侧改色 | A、B 同时变为橙色 | A 为橙色，B 保留青色 |
| 刷新 B | 两块面板保持橙色 | B 调用 `markWorldDirty()` 后变为橙色 |

“隐藏 / 恢复 B”切换 `node.active`。WorldPanel 自动化用例单独覆盖 `node.visible`。画面被 3D 几何体遮挡不会自动拦截 UI 输入。

## 维护约定

- 所有场景和资源放在同一个目录。新增场景时保持场景名、自动化类、`@runScene` 和列表项一一对应。
- 两份裁剪配置的非世界 UI 模块保持一致。在 Creator 与 CLI 的项目设置中同步调整，保持全局默认键不变。
- 沿用项目已有的 `automation-framework`。输入用例从屏幕点进入引擎触摸分发，截图覆盖实际渲染结果。无需新增 CI 任务。
