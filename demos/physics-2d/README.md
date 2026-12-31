# Creator 2D 物理实验

先用包含 [cocos4 #531](https://github.com/cocos/cocos4/pull/531) 的引擎打开测试项目。从 [assets/cases/2D/physics-2d](../../assets/cases/2D/physics-2d) 双击场景并预览。在 **项目 → 项目设置 → 功能裁剪 → 2D 物理系统** 中选择后端。等待编译结束，重新预览。画面标题或右上角显示正在运行的 Builtin、JS、WASM 或 JSB。某个实验需要其他后端时，画面会提示如何切换。

这里介绍 Builtin 和 Box2D v2 的 8 个基础场景。使用支持 Box2D v3 的引擎时，另有 [9 个关卡及专项实验、v2 与 v3 对照步骤](README-v3.md)。

### Creator 3.8.4 预览

3.8.4 还会根据偏好设置中实验室的 Box2D WASM 开关决定预览加载哪个模块。这个开关可能与自定义引擎的功能裁剪选项不同。请在 **扩展 → 扩展管理器 → 已安装扩展** 中确认 [physics-preview](../../extensions/physics-preview/main.js) 已启用。新放入扩展时可先刷新列表。扩展在加载和模块配置变更时同步当前项目的本地偏好，保留其他项目的全局设置。作用范围限于 Creator 3.8.4 和提供独立 JS、WASM 选项的自定义引擎。Builtin 不需要这个开关。

物理场景可以关闭 Spine。项目加载时也会执行其他场景脚本的属性装饰器，Spine 示例在模块缺失时使用基础属性类型，避免在物理场景启动前报错。需要运行 Spine 示例时，请在功能裁剪中选回对应版本。

## 从双盒开始

| 场景 | 后端 | 操作与预期 |
| --- | --- | --- |
| [Physics2DLab](../../assets/cases/2D/physics-2d/Physics2DLab.scene) | Builtin 或 Box2D v2 | 检查器中选中 Canvas/DoubleBox，两个盒子的 Angle 分别为 −25°、35°。在预览里点击 Rotate A 或 Rotate B，只有对应的角度增加 15°。先 Reset 再 Open gap，Builtin 交点从 4 个变成 0 个，Box2D 的射线由 BLOCKED 变为 CLEAR。 |
| [PhysicsBuiltinIntersections](../../assets/cases/2D/physics-2d/PhysicsBuiltinIntersections.scene) | Builtin | 点按或拖动 B。蓝色和橙色箭头表示两侧的切线。切换交叉、包含、共边、相切、圆周重合、凹多边形。完全包含时有重叠但没有边界交点。分别把盒子和圆拖到四边和四角，橙色描边应留在绘图区内，不遮挡结果。点击“恢复初始设置”后应显示 4 个交点。 |
| [PhysicsBoxAngles](../../assets/cases/2D/physics-2d/PhysicsBoxAngles.scene) | Box2D v2 | 调整 A 的角度，观察 B 的命中点和法线保持不变。再旋转共用节点，两盒的世界角一起改变。 |
| [PhysicsCompoundBody](../../assets/cases/2D/physics-2d/PhysicsCompoundBody.scene) | Box2D v2 | 暂停，圆形从 A 换绑到 B，两边的碰撞体数量由 3/1 变成 2/2，合计质量不变。继续运动，检查圆形跟随 B。 |

## 一帧里有几个物理步？

打开 [PhysicsFixedUpdate](../../assets/cases/2D/physics-2d/PhysicsFixedUpdate.scene)，选择 Builtin 或 Box2D v2。需要引擎导出 `PhysicsComponent2D`。旧引擎会在本场景显示升级提示，其他场景仍可运行。

青球在 `update(dt)` 中按帧时间移动。示例脚本继承 `PhysicsComponent2D`，在 `protected fixedUpdate(dt: number)` 中驱动橙球。计数和步长都直接取自[实际回调](../../assets/cases/2D/physics-2d/PhysicsFixedUpdate.ts)。Box2D 每步设置刚体速度，Builtin 只做碰撞检测，因此由回调按速度乘以步长移动节点。两球的目标速度均为每秒 192 个世界单位。

| 操作 | 观察结果 |
| --- | --- |
| 选择 30 Hz | 每步约 33.333 ms，橙球每步前进 6.4 个单位。约 60 帧每秒时，图表中常见灰点和单步交替。 |
| 选择 120 Hz | 每步约 8.333 ms，橙球每步前进 1.6 个单位。约 60 帧每秒时，一帧通常有两个物理步。 |
| 暂停物理 | 青球和渲染计数继续前进，橙球停住，物理总步数不变，本帧步数为 0。 |
| 暂停时重置，随后继续 | 橙球回到 X = 64，物理计数归零，频率恢复 30 Hz。继续后从起点出发。 |

图表每列代表一帧，记录最近 60 帧，灰点表示该帧没有执行物理步。本实验允许每帧最多追赶 8 步。实际步数取决于帧间隔和累积时间，低帧率下两球可能出现距离差。切换频率会清空累积时间和图表，保留计数。

自动模拟在 `lateUpdate` 之后、每次 2D 物理步开始之前调用已启用的 `PhysicsComponent2D` 组件的 `fixedUpdate(dt)`。普通 `Component` 即使有同名方法也不会收到回调。连续多个子步之间，Box2D 示例用 `getWorldCenter()` 判断方向，等帧末物理变换写回节点后再绘制。直接调用 `PhysicsSystem2D.step()` 或运行 3D 物理都不会触发这个回调。

## 对照默认缩放与跨节点绑定

两个场景各有三个 64 × 32 的盒子，密度为 1。每行的探测点位于中心右侧 48 个世界单位。颜色与命中数来自物理世界的 `testPoint()`。

- [PhysicsLegacyScale](../../assets/cases/2D/physics-2d/PhysicsLegacyScale.scene) 保留默认绑定。横向放大 A 后三个盒子都变宽，总质量从 6 变为 12，命中数从 0 变为 3。
- [PhysicsScaleBinding](../../assets/cases/2D/physics-2d/PhysicsScaleBinding.scene) 从上到下依次为默认绑定、指定 B、指定 A。按下表操作，观察中间盒何时改变。

| 操作 | 盒宽（上、中、下） | A / B 质量 | 命中 |
| --- | --- | --- | --- |
| 初始 | 64、64、64 | 4 / 2 | 0 |
| A 横向放大至 2 倍 | 128、64、128 | 8 / 2 | 2 |
| 中间盒执行 apply() | 128、128、128 | 8 / 4 | 3 |
| 解除中间盒绑定 | 128、128、128 | 12 / 无碰撞体 | 3 |
| 恢复初始设置 | 64、64、64 | 4 / 2 | 0 |

显式绑定时，形状按目标刚体的局部坐标保存。缩放源节点 A 会重建属于 A 的两个夹具。显式调用 `apply()` 才会按源节点当前变换重新采样 B 上的中间盒。

## 比较求解参数

在 [PhysicsSolverOptions](../../assets/cases/2D/physics-2d/PhysicsSolverOptions.scene) 中，每次调整都会从相同初始条件重建实验，固定步长为 1/60 秒。等到第 90 步再比较。

1. 在 JS、使用新绑定的 WASM 或支持这两个接口的原生 JSB 上运行。连续碰撞开启时，小球被厚度为 4 的薄墙拦住。关闭后，小球每步前进 32 个世界单位，穿过薄墙。
2. 将速度和位置迭代都调到 1，记录堆高与重叠量。关闭热启动，再比较两组结果。
3. 按当前参数重跑，应得到相同结果。恢复初始设置后，小球应再次被拦住，堆叠也恢复。跨后端比较变化趋势，数值允许有差异。

### 确认实际加载的 Box2D v2

JS、配套的 WASM / asm.js 和原生 JSB 均可调节速度迭代、位置迭代、连续碰撞和热启动。两项迭代默认各为 10，两个开关默认开启。使用自己的原生绑定或旧依赖时，先用 `supportsSolverOption()` 逐项查询。Builtin 没有刚体求解器。`PhysicsFixedUpdate` 不依赖这些开关。

1. 通过 Dashboard 打开项目，使用包含 [引擎 #531](https://github.com/cocos/cocos4/pull/531) 的自定义引擎。WASM 和 asm.js 使用 [external `v4.0.0-11`](https://github.com/cocos/cocos-engine-external/releases/tag/v4.0.0-11) 中包含 [#529](https://github.com/cocos/cocos-engine-external/pull/529) 的版本。该标签曾更新，应核对提交 `32d2eb6a` 或发布页的文件校验值。旧版 `-10` 和更新前的 `-11` 只有迭代次数可调。
2. 如果预览仍显示 **不支持**，先确认右上角是 **Box2D v2 · WASM**。检查浏览器网络请求中的 `box2d.release.wasm.wasm`，本版文件大小为 179,828 字节。使用旧缓存时刷新引擎的 `native/external` 和 CI 依赖缓存，执行 **开发者 → 编译引擎**，待编译结束再重新预览。使用官方新版包无需手动替换单个文件。
3. 在浏览器中测试 JS 和 WASM。验证 JSB 时运行原生构建，检查场景显示 **Box2D v2 · JSB**。比较堆高时保持连续碰撞设置相同。

第 90 步的参考读数如下。速度和位置迭代各为 1，连续碰撞关闭，小球应穿过薄墙。具体数值会随平台和实现略有变化。

| 后端 | 开启热启动 | 关闭热启动 |
| --- | ---: | ---: |
| JS | 235.8 px | 108.4 px |
| WASM | 234.5 px | 106.4 px |
| macOS arm64 JSB | 234.5 px | 106.4 px |

## 自动复测

通过 Dashboard 打开本项目，等 Creator 完成导入。保持预览分辨率为项目设计尺寸 960 × 640。在测试项目根目录执行以下命令，使用本机 Chrome 和独立安装的 Playwright Core。

```sh
TOOLS=$(mktemp -d)
npm install --prefix "$TOOLS" playwright-core
export NODE_PATH="$TOOLS/node_modules"
export CREATOR_URL=http://localhost:7456/
export PHYSICS_BACKEND=builtin
export PHYSICS_REPORT="$TOOLS/screenshots/$PHYSICS_BACKEND"
node --test demos/physics-2d/creator-playtest.cjs
```

端口以本项目的预览地址为准。每次切换后端后把 `PHYSICS_BACKEND` 改为 `builtin`、`box2d` 或 `box2d-wasm`，同步更换可选的截图目录再运行。脚本按场景 UUID 访问 Creator，同时核对预览配置、运行时 `selector.id` 和 Chrome 是否下载了 Box2D 的 `.wasm` 文件。它会发送触摸输入、读取底层开关和画面标签，并检查运动结果。WASM 用例要求新绑定，旧包会在求解器测试中失败。脚本不修改项目设置。移动设备和原生 JSB 需另行验证。

只复测固定步场景时，沿用上面的环境变量，执行以下命令。独立模式要求实际支持 `PhysicsComponent2D`。全量模式遇到旧引擎时会验证兼容提示并继续运行其余场景。

```sh
PHYSICS_FIXED_ONLY=1 node --test demos/physics-2d/creator-playtest.cjs
```
