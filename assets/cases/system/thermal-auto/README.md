# 自动温控（引擎自适应）

演示引擎自动温控：N 层全屏叠加平面制造 GPU 负载，中间一个旋转立方体作为 FSR 边缘判据；
主页面看状态，参数页调降档/升档参数。

> 阶段 1：3D 负载 + 静态 UI（已完成）。
> 阶段 2：接线 `thermal.enable` / `setAutoMode` / `setAutoPolicy` / `setDowngradeLadder` / `pause` / `resume` / FSR / 面板刷新（已完成）。
> 阶段 3：补全 README + 注册到 `assets/auto-test-config.json`。

## 运行前提（重要）

1. **Cocos Creator 3.8.8**（编辑器壳）。
2. **自定义引擎 `cocos4`**（4.0.0-beta.3）。用 Creator 自带的 3.8.8 引擎时 `cc.thermal` 是 `undefined`。
3. 构建 / 预览时勾选 **`thermal` + `thermal-auto`**（自动档需要自动状态机）。
4. 渲染管线切到 **custom-pipeline**（FSR 只存在于自定义管线）。

## 场景

`thermal-auto.scene` 结构（最小集）：

- `Main Light`（平行光，不投影）；
- `Camera`（透视、fov 45，位置由脚本按屏幕宽高比自适应，z ≈ 5.3）；
- `Canvas`（UITransform 960×640 + Canvas + Widget），`thermal-auto.ts` 挂在 **Canvas 节点**上，
  UI 全部由代码创建。

## 3D 负载

- **默认 0 层**；拖动主栏 `负载 +` 或参数页「平面层数」增加 1~16 层。
- 每层是一张全屏四边形，放在 `z = -30 - i * 0.15`（相机后方远处，层间递减避免 z-fighting），
  使用压测工程同款 `HeatShader3D.effect` + `Mat_HeatShader3D.mtl`：加法混合、64 次 ALU 迭代，
  单像素成本固定，所以层数 ≈ GPU 负载。
- 每层材质是 `MaterialInstance`，只覆盖 `depthStencilState.depthTest = true`（.mtl 原本为 false），
  让立方体挡住它背后那几个像素、保住 FSR 判据；其余与压测工程一致（约 5~10% 额外片元量）。
- 颜色由层数决定（照抄压测工程 Load 模式）：1 层偏蓝 → 8 层偏红，alpha 按层数做叠加补偿，
  16 层不过曝。
- **中间立方体**：边长 2.0，位于原点，比平面更靠近相机；橙色 `#FF8A3D`；
  x 轴 21°/s、y 轴 34°/s 双轴旋转，作为 FSR 0.70 / 0.30 边缘锐度的判据。
- 天空盒关闭，clearColor 深灰 `(40,44,52)`。

## UI

- 主页面：右上角状态面板（auto / 阶段 / 档位 / scale / fps 目标 / 实测 fps / 帧时间 / FSR / GPU 负载
  + 3 行动作日志）；底部单行 5 项：
  `负载 −`、`N 层`、`负载 +`、`暂停判定`、`参数 ⚙`。
- 参数页（半透明覆盖层，3D 从背后透出）：
  - 标签页 1「降档 · 负载」：平面层数 / 触发阈值 / 冷却时间 / 单帧钳制 / 采样窗口（⚠ 需重启场景）；
  - 标签页 2「升档 · 地板」：自动升档 / 探测间隔 / 观察窗 / 退避基数 / 退避上限 /
    帧率地板 / 分辨率地板 / FSR；
  - 滑杆为自绘（无图片资源、无 cc.Slider）：点轨道跳转、按住拖动，值 + 单位显示在右侧，
    偏离默认值加 `*`。
- 面板「阶段」由事件 + 策略参数推算（引擎没有暴露状态机），带 `ⓘ`。

## 关于开 / 关与人工干预

- 温控的"开/关"是**编译期**行为（功能裁剪里勾不勾 `thermal`），本场景不提供运行时开关。
  需要 A/B 对照时构建两次（勾 / 不勾 thermal），在同一台机器、同一负载下各跑一轮。
- 本场景只观察引擎的自动决策，唯一允许的人工干预是「暂停判定」（冻结档位后看温度是否回落）。

## 文件

- `thermal-auto.ts` - 用例脚本：3D 负载 + 主页面 + 参数页 + 温控接线。
- `thermal-auto.scene` - 场景（3D 相机 + 平行光 + Canvas + 脚本）。
- `README.md` - 本文件。

## 阶段清单

- [x] 阶段 1：3D 负载 + 静态 UI
- [x] 阶段 2：接线（enable / auto mode / policy / ladder / pause / resume / FSR / 面板 / 日志）
- [ ] 阶段 3：README 补全 + `assets/auto-test-config.json` 注册
