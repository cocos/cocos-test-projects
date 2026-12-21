# Creator 2D 物理实验

先用包含 [cocos4 #531](https://github.com/cocos/cocos4/pull/531) 的引擎打开测试项目。从 [assets/cases/2D/physics-2d](../../assets/cases/2D/physics-2d) 双击场景并预览。在 **项目 → 项目设置 → 功能裁剪 → 2D 物理系统** 中选择后端。等待编译结束，重新预览。画面标题或右上角显示正在运行的 Builtin、JS、WASM 或 JSB。某个实验需要其他后端时，画面会提示如何切换。

### Creator 3.8.4 预览

3.8.4 还会根据偏好设置中实验室的 Box2D WASM 开关决定预览加载哪个模块。这个开关可能与自定义引擎的功能裁剪选项不同。请在 **扩展 → 扩展管理器 → 已安装扩展** 中确认 [physics-preview](../../extensions/physics-preview/main.js) 已启用。新放入扩展时可先刷新列表。扩展在加载和模块配置变更时同步当前项目的本地偏好，保留其他项目的全局设置。作用范围限于 Creator 3.8.4 和提供独立 JS、WASM 选项的自定义引擎。Builtin 不需要这个开关。

物理场景可以关闭 Spine。项目加载时也会执行其他场景脚本的属性装饰器，Spine 示例在模块缺失时使用基础属性类型，避免在物理场景启动前报错。需要运行 Spine 示例时，请在功能裁剪中选回对应版本。

## 从双盒开始

| 场景 | 后端 | 操作与预期 |
| --- | --- | --- |
| [Physics2DLab](../../assets/cases/2D/physics-2d/Physics2DLab.scene) | Builtin 或 Box2D v2 | 检查器中选中 Canvas/DoubleBox，两个盒子的 Angle 分别为 −25°、35°。在预览里点击 Rotate A 或 Rotate B，只有对应的角度增加 15°。先 Reset 再 Open gap，Builtin 交点从 4 个变成 0 个，Box2D 的射线由 BLOCKED 变为 CLEAR。 |
| [PhysicsBuiltinIntersections](../../assets/cases/2D/physics-2d/PhysicsBuiltinIntersections.scene) | Builtin | 点按或拖动 B。蓝色和橙色箭头表示两侧的切线。切换交叉、包含、共边、相切、圆周重合、凹多边形。完全包含时有重叠但没有边界交点。 |
| [PhysicsBoxAngles](../../assets/cases/2D/physics-2d/PhysicsBoxAngles.scene) | Box2D v2 | 调整 A 的角度，观察 B 的命中点和法线保持不变。再旋转共用节点，两盒的世界角一起改变。 |
| [PhysicsCompoundBody](../../assets/cases/2D/physics-2d/PhysicsCompoundBody.scene) | Box2D v2 | 暂停，圆形从 A 换绑到 B，两边的碰撞体数量由 3/1 变成 2/2，合计质量不变。继续运动，检查圆形跟随 B。 |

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

WASM 实验需要同时更新引擎适配层和 `cocos-engine-external/emscripten/box2d` 中配套的二进制、asm.js 回退包及类型声明。更换依赖后在 Creator 中执行 **开发者 → 编译引擎**，等编译完成再刷新页面。已发布的 `v4.0.0-10`、`v4.0.0-11` 没有导出这两个开关，仍可使用两项迭代设置。旧包上 `supportsSolverOption` 会返回 `false`，示例显示“不支持”，业务代码应先查询再调用 `configureSolver`。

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
