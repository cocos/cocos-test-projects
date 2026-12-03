# 手动温控

演示"用户预设 4 个画质套餐，随时一键切换"：每个套餐同时改变 **立方体数量（业务）+ 渲染分辨率（引擎）+ 帧率（引擎）**，FSR 自动跟随分辨率。

| 档 | cubes | scale | fps | 相对上一档只改了 |
| --: | --: | --: | --: | :-- |
| ① 全开 | 1000 | 1.00 | 60 | — |
| ② 省显存 | 1000 | 0.30 | 60 | 只降分辨率 |
| ③ 减负载 | 500 | 0.30 | 60 | 只减业务负载 |
| ④ 极省 | 500 | 0.30 | 30 | 只降帧率 |

> 阶段 1（已完成）：静态 UI + 可跑的 3D 背景。
> 阶段 2（已完成）：接线 —— 套餐 / 升降档 / FSR / enable-disable / 面板 / 回调日志。
> 阶段 3：补全本 README + 注册到 `assets/auto-test-config.json`。

## 运行前提（重要）

1. 使用自定义引擎，4.0.0版本。
2. 修改cc.config.json
目前暂时缺Editor的按钮，需要在 \cocos4\cc.config.json 中添加插件。
修改前：
```
"base": {
            "modules": ["base", "thermal"],
            "dependentAssets": [
                "970b0598-bcb0-4714-91fb-2e81440dccd8",
                "bcd64cc6-2dd9-43f6-abbe-66318d332032",
                "d930590d-bb92-4cc8-8bd1-23cd027f9edf",
                "a3cd009f-0ab0-420d-9278-b9fdab939bbc"
            ]
        },
```
修改后：
```
"base": {
            "modules": ["base"],
            "dependentAssets": [
                "970b0598-bcb0-4714-91fb-2e81440dccd8",
                "bcd64cc6-2dd9-43f6-abbe-66318d332032",
                "d930590d-bb92-4cc8-8bd1-23cd027f9edf",
                "a3cd009f-0ab0-420d-9278-b9fdab939bbc"
            ]
        },
```
cocos 4.0.0重新跑npm i，把包打进去。
3. 渲染管线切到 **custom-pipeline**（项目设置 → 引擎管理器 / 图形设置 → 新渲染管线）。

## 场景

`thermal-manual.scene` 

- `Main Light`（平行光）；
- `Camera`（透视、fov 45、position `0/0/10`、far 1000，可见 DEFAULT 层）；
- `CubeGrid`（运行时创建，1000 个立方体 10×10×10 网格，每帧缓慢自转）；
- `Canvas`（UITransform 960×640 + Canvas + Widget，UI 相机 `UICamera_Canvas`），
  `thermal-manual.ts` 挂在 **Canvas 节点**上，UI 全部由代码创建。

## 控件（阶段 2）

- **套餐行**：① 全开 / ② 省显存 / ③ 减负载 / ④ 极省 → `thermal.setTier(0..3)`；
  同一帧内 cubes / scale / fps 一起变（`setTier` 帧末生效，面板下一帧更新）。
- **其它行**：`↓ 降一档` / `↑ 升一档` → `stepDown()/stepUp()`；`FSR on/off` → `setFsrEnabled()`；
  `enable` / `disable`（文字随状态切换）→ `enable()/disable()`。
- **没有独立的 restore 按钮**：`disable()` 本身就会 restore 到 base（档 0 / 1000 / 1.00 / 60），
  所以"回到 base"直接用 disable 即可。再次 `enable()` 时 config 不会重新生效（引擎只告警一次）。
- **cubes 只由档位的 `onApply` 驱动**，没有手动加减入口；面板显示业务实际值，
  与当前档预设不一致时红字标 `≠预设 N`。

## 文件

- `thermal-manual.ts` - 用例脚本：UI 构建 + 立方体负载 + 温控接线。
- `thermal-manual.scene` - 场景（3D 相机 + 平行光 + Canvas + 脚本）。
- `README.md` - 本文件。

## 阶段清单

- [x] 阶段 1：静态 UI + 可跑的 3D 背景
- [x] 阶段 2：接线（套餐 / 升降档 / FSR / enable-disable / 面板 / 回调日志）
- [ ] 阶段 3：README 补全 + `assets/auto-test-config.json` 注册
