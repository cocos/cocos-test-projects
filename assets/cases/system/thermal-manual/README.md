# 手动温控

演示"用户预设 4 个画质套餐，随时一键切换"：每个套餐同时改变 **立方体数量（业务）+ 渲染分辨率（引擎）+ 帧率（引擎）**，FSR 自动跟随分辨率。

| 档 | cubes | scale | fps | 相对上一档只改了 |
| --: | --: | --: | --: | :-- |
| ① 全开 | 1000 | 1.00 | 60 | — |
| ② 省显存 | 1000 | 0.30 | 60 | 只降分辨率 |
| ③ 减负载 | 500 | 0.30 | 60 | 只减业务负载 |
| ④ 极省 | 500 | 0.30 | 30 | 只降帧率 |

## 运行前提（重要）

1. **Cocos Creator 3.8.8**（编辑器壳）+ **自定义引擎 `cocos4`（4.0.0）**。用 Creator 自带的 3.8.8 引擎时 `cc.thermal` 是 `undefined`。
2. 在 Creator 里打开 **项目设置 → 引擎管理器 → 功能裁剪**，找到「性能 / 温控」分组，勾选 **温控系统**（手动档不需要自动策略），然后**重新构建**。
   **不需要再修改 `cc.config.json` 或引擎配置**：功能裁剪面板已经提供这个开关。
3. 渲染管线切到 **custom-pipeline**（项目设置 → 引擎管理器 / 图形设置 → 新渲染管线）。

## 场景

`thermal-manual.scene`

- `Main Light`（平行光）；
- `Camera`（透视、fov 45、far 1000，可见 DEFAULT 层；距离由脚本按屏幕宽高比自适应）；
- `CubeGrid`（运行时创建，1000 个立方体 10×10×10 网格，每帧缓慢自转）；
- `Canvas`（UITransform 960×640 + Canvas + Widget，UI 相机 `UICamera_Canvas`），
  `thermal-manual.ts` 挂在 **Canvas 节点**上，UI 全部由代码创建。

## 控件

- **套餐行**：① 全开 / ② 省显存 / ③ 减负载 / ④ 极省 → `thermal.setTier(0..3)`；
  按钮按底栏宽度 4 等分，文案分两行（名称 + `cubes/scale/fps`）；同一帧内 cubes / scale / fps 一起变
  （`setTier` 帧末生效，面板下一帧更新）。
- **其它行**：`↓ 降一档` / `↑ 升一档` → `stepDown()/stepUp()`；`FSR on/off` → `setFsrEnabled()`；
  `enable` / `disable`（文字随状态切换）→ `enable()/disable()`。
- **没有独立的 restore 按钮**：`disable()` 本身就会 restore 到 base（档 0 / 1000 / 1.00 / 60），
  所以"回到 base"直接用 disable 即可。再次 `enable()` 时 config 不会重新生效（引擎只告警一次）。
- **cubes 只由档位的 `onApply` 驱动**，没有手动加减入口；面板显示业务实际值，
  与当前档预设不一致时红字显示 `实际≠预设`（如 `500≠1000`）。
- **状态面板在左上角**（避开刘海/胶囊），两列字段：
  左列 `tier / cubes / scale / FSR / 引擎写入`，右列 `target fps / real fps / avg frame / minScale`，
  下方 3 行回调日志；字号 22。

## 文件

- `thermal-manual.ts` - 用例脚本：UI 构建 + 立方体负载 + 温控接线。
- `thermal-manual.scene` - 场景（3D 相机 + 平行光 + Canvas + 脚本）。
- `README.md` - 本文件。

## 阶段清单

- [x] 阶段 1：静态 UI + 可跑的 3D 背景
- [x] 阶段 2：接线（套餐 / 升降档 / FSR / enable-disable / 面板 / 回调日志）
- [ ] 阶段 3：注册到 `assets/auto-test-config.json`（README 已补全）
