# Box2D v3 关卡与后端对照

## 在 Creator 里运行

在 [8 个基础场景](README.md) 上增加 9 个场景，共 17 个。请使用包含 [cocos4 #483](https://github.com/cocos/cocos4/pull/483) 的自定义引擎。打开 [assets/cases/2D/physics-2d](../../assets/cases/2D/physics-2d)，双击场景并预览。关卡和实验都有自己的 `.scene`，可直接触摸或点击。无需先运行下面的网页构建脚本。

项目默认选用 Builtin，建议先打开 **PhysicsBuiltinIntersections**，拖动轮廓 B。体验两关时，在 **项目设置 → 功能裁剪 → 2D 物理系统** 中选择 Box2D v2 或 v3，重新预览或构建。一次构建只选择一种后端。若要并排比较 v2 与 v3，可使用下文的独立 Web 对照页。选择不支持该实验的后端时，场景会显示切换提示。

请使用浏览器预览 v3。Creator 默认原生模拟器的 Box2D 绑定仅支持 v2。需要验证 v3 的 JSB 路径时，请重新构建、编译并运行独立原生应用，确认 `USE_BOX2D_V3=ON`、`USE_BOX2D_JSB=OFF`。

| Creator 场景 | 操作主题 | 后端 |
| --- | --- | --- |
| [Physics2DLab](../../assets/cases/2D/physics-2d/Physics2DLab.scene) | 同节点双盒与开缝 | Builtin / v2 / v3 |
| [PhysicsFixedUpdate](../../assets/cases/2D/physics-2d/PhysicsFixedUpdate.scene) | 固定步长与物理暂停 | Builtin / v2 / v3 |
| [PhysicsSolverOptions](../../assets/cases/2D/physics-2d/PhysicsSolverOptions.scene) | 热启动与连续碰撞 | v2 |
| [PhysicsLegacyScale](../../assets/cases/2D/physics-2d/PhysicsLegacyScale.scene) | 默认绑定与缩放 | v2 |
| [PhysicsScaleBinding](../../assets/cases/2D/physics-2d/PhysicsScaleBinding.scene) | 跨节点绑定与缩放 | v2 |
| [PhysicsCargoStation](../../assets/cases/2D/physics-2d/PhysicsCargoStation.scene) | 货运站 | v2 / v3 |
| [PhysicsRescuePassage](../../assets/cases/2D/physics-2d/PhysicsRescuePassage.scene) | 狭道救援 | v2 / v3 |
| [PhysicsShapeQuery](../../assets/cases/2D/physics-2d/PhysicsShapeQuery.scene) | 射线、扫掠与胶囊 | v2 / v3 |
| [PhysicsMaterials](../../assets/cases/2D/physics-2d/PhysicsMaterials.scene) | 弹性、摩擦与求解设置 | v2 / v3 |
| [PhysicsJoints](../../assets/cases/2D/physics-2d/PhysicsJoints.scene) | 六种关节 | v2 / v3 |
| [PhysicsCollisionFilters](../../assets/cases/2D/physics-2d/PhysicsCollisionFilters.scene) | 传感器与碰撞分组 | v2 / v3 |
| [PhysicsCompoundBody](../../assets/cases/2D/physics-2d/PhysicsCompoundBody.scene) | 复合刚体与换绑 | v2 / v3 |
| [PhysicsBoxAngles](../../assets/cases/2D/physics-2d/PhysicsBoxAngles.scene) | 独立角度与射线命中 | v2 / v3 |
| [PhysicsBuiltinIntersections](../../assets/cases/2D/physics-2d/PhysicsBuiltinIntersections.scene) | 世界交点与双侧切线 | Builtin |
| [PhysicsSurfaceMaterial](../../assets/cases/2D/physics-2d/PhysicsSurfaceMaterial.scene) | 表面材质与撞击 | v3 |
| [PhysicsBreakableJoint](../../assets/cases/2D/physics-2d/PhysicsBreakableJoint.scene) | 关节断裂与修复 | v3 |
| [PhysicsWorkerTrajectory](../../assets/cases/2D/physics-2d/PhysicsWorkerTrajectory.scene) | Worker 轨迹预测 | v3 Web |

- 在 **Physics2DLab** 中，选中 `Canvas/DoubleBox` 查看两个碰撞体的角度。预览时点击 **Rotate A** 或 **Rotate B**，对应盒子的局部角度增加 15°。以初始角度打开间隙时，Builtin 的交点从 4 个变为 0 个。两个 Box2D 版本中射线均可通过，v3 半径为 46 的圆仍会被挡住。
- 在新增的 9 个场景中，`PhysicsLab` 通过 [CourseLab](../../assets/cases/2D/physics-2d/CourseLab.ts) 创建物理对象和操作面板。点击参数按钮循环切换数值，点击主操作按钮运行。选择 **恢复初始设置** 可以重试。关卡与网页对照共用 [物理模型](../../assets/cases/2D/physics-2d/models)。
- **PhysicsWorkerTrajectory** 需要启用 Worker 和 WorkerPool，并使用支持 Web Workers、WebAssembly 和资源计时的浏览器。它从 Web 构建中已加载的 v3 WASM 地址获取模块。若预览环境未提供该地址，请用 Web Mobile 构建运行。
- 射线与扫掠场景中，v2 可投射射线、落下盒子。v3 还可投射圆、盒或胶囊，落下胶囊。狭道场景两端默认都是盒形，v3 可以额外开启或关闭辅助停车。

## 运行独立 Web 实验

先在引擎仓库安装依赖并获取配套的 `cocos-engine-external`。从本仓库根目录执行以下命令。如果引擎位于同级的 `../cocos4`，可以省略第一行。

```sh
export ENGINE_ROOT=/path/to/cocos4
node demos/physics-2d/build.cjs
node --test demos/physics-2d/trajectory.test.mjs
python3 -m http.server 48761 --bind 127.0.0.1 --directory build/physics-2d
```

打开 [单独操作与调参](http://127.0.0.1:48761/) 或 [并排对照](http://127.0.0.1:48761/compare.html)。构建脚本使用指定引擎的 ccbuild，分别生成 Builtin、Box2D v2 WASM 和 Box2D v3 WASM。对照页把相同输入发送到两个独立页面，每页只运行一套后端。物理步长为 1/60 秒。输出目录 `build/physics-2d` 中的引擎和 WASM 均可重新生成。

自定义 ccbuild 脚本可参考 [build.cjs](build.cjs) 明确列出所需功能，v3 构建只选择 `physics-2d-box2d-v3` 作为 2D 后端。使用 `getFeatures().filter(...)` 时，保留兼容标记 `physics-2d-legacy-default` 会在构建和预览中裁掉 v3。若要从全量列表切换到 v3，请先移除所有以 `physics-2d-` 开头的项，再加入 `physics-2d-box2d-v3`。

## 可玩关卡

| 关卡 | 两版共有的玩法 | v3 可直接验证的能力 |
| --- | --- | --- |
| 货运站 | 发车给复合货件一个冲量，重力使其落到同速传送带。锁扣受力越过相同阈值时开闸，货件进入收货 Sensor。两版都可补推或手动开闸。 | 表面带速、撞击接近速度和关节过载事件由引擎提供。单独试玩可打开滚动阻力和传送段 Y 轴锁。 |
| 狭道救援 | 点击画布设置目标后驶向目标，通过两处偏轴挡板，先取得信标再进入泊位。过程使用实际刚体、射线、接触和 Sensor。 | 胶囊扫掠看见中心射线错过的障碍，可以在实际接触之前停车。切换盒形可用与 v2 同尺寸的探头对照，切换圆形则可通过原来的直行缝隙。 |

货运站的默认对照使用同一份关卡布置、发车力度 3、带速 2.5 m/s 和开闸阈值 16 N。滚动阻力为 0，Y 轴导向关闭。点「同时发车」可观察两侧的货件都在过载后开闸并进入收货区。阈值改成 0 后，两侧都由手动开闸。改带速或阈值会同步重置场景。

| 效果 | v2 的实现 | v3 的实现 |
| --- | --- | --- |
| 传送带 | 在 `PRE_SOLVE` 调用 `contact.setTangentSpeed()`，接触约束会推动货件。 | 设置 `Box2D3.collider(belt).tangentSpeed`，再调用 `belt.apply()` 更新表面材质。 |
| 自动开闸 | Demo 在每个固定步结束后读取 v2 关节反作用力，达到阈值即解除锁扣，再驱动闸门铰链。 | 在 `Box2D3.joint(latch)` 上设置 `breakForce` 并监听 `Physics2DEventType.JOINT_BREAK`。求解器在子步中检查过载，脚本在固定步结束后驱动闸门铰链。 |
| 撞击速度 | 用接触点相对速度在法线上的投影估算。 | 确认 `supportsHitEvents` 后，设置 `Box2D3.collider(door).enableHitEvents = true`，在闸门碰撞体上监听 `Physics2DEventType.HIT` 读取求解器报告的接近速度。两侧数值各有采样口径。 |
| 滚动阻力、平移轴锁 | 可施加阻转力矩或通过关节构造近似效果。 | 在 `Box2D3.collider(belt)` 上设置 `rollingResistance`，在 `Box2D3.body(cargo)` 上设置 `lockPositionY`。 |

共用脚本先查询 `PhysicsSystem2D.instance` 上的能力开关，再读取 `cc.Box2D3`、`cc.Physics2DEventType` 或 `cc.EPhysicsMaterialCombine2D`。这些接口只在 v3 构建中导出。具体调用可查看 [货运站](../../assets/cases/2D/physics-2d/models/cargo-course.js) 和 [专项实验](../../assets/cases/2D/physics-2d/models/scenarios.js)。

在这个 Web 对照中，v2 通过 WASM 绑定的 `GetReactionForce()` 在步末采样。v3 的阈值检查发生在求解子步中，所以临界值附近的结果可能不同。

[狭道救援](http://127.0.0.1:48761/compare.html?scenario=probe) 默认两边均用 28 × 52 的盒形。点击「同时驶向目标」，两边的中心射线都能通过。v2 实际接触挡板，v3 的脚本根据扫掠结果提前 6 个场景单位停车。取消「v3 扫掠辅助停车」再试，两侧都会接触挡板，v3 仍报告扫掠命中。切换形状或辅助开关会同步重置两侧。

重置后依次点击标记 1、2、3，每次选好航点再驶向目标，两个版本都能完成救援。

## 专项实验

| 实验 | 操作和预期现象 |
| --- | --- |
| 射线、扫掠与胶囊 | 射线擦过障碍。v3 的圆、盒、胶囊扫掠命中并显示命中比例和法线。v3 胶囊与 v2 盒形下落均触发落地事件。 |
| 摩擦、弹性与求解设置 | 右侧默认比左侧弹得高、滑得短。可单独调右侧的弹性和摩擦。v3 还可调求解子步，或把反弹阈值升至 12 m/s，观察这次下落的反弹消失。 |
| 六种关节 | 同时观察距离、弹簧、固定、铰链、滑动和车轮。切换马达方向可反转铰链和滑块，修改频率可改变弹簧振动。 |
| Sensor 与碰撞分组 | 默认圆体穿过 Sensor，收到一次进入和离开，再由闸门挡住。关闭闸门分组后应穿过闸门。关闭 Sensor 后应被第一个区域挡住。 |
| 复合碰撞体与轴锁 | 翼板和独立圆形都绑定刚体 A，受力后随 A 移动。在网页实验和 v3 场景开启换绑后，圆形在运行中改挂到 B（v2 场景使用手动换绑），A/B 的碰撞体数量由 3/1 变为 2/2，质量随之重新计算。v3 可选世界 X 或 Y 轴锁，检查 A 沿该轴的位移。 |
| 表面材质与撞击 | 在 v3 中落到传送带上，比较正负切向速度和摩擦混合规则引起的位移。把撞击阈值升到 20 m/s 后，这次落地仍搬运物体，撞击计数应为零。 |
| 可断裂关节 | 在 v3 中同时加载两个悬挂物。左侧默认的 4 N 阈值会触发一次断裂并落地，右侧 80 N 继续悬挂。点击修复按钮会关闭左侧阈值并重新启用原关节组件，左侧回到悬挂高度，断裂次数仍为 1。 |
| Worker 轨迹预测 | 只在 v3 构建中提供。调整发射角和速度，用同一份快照分别在页面和 Worker 中运行，比较首次接触步、轨迹坐标和耗时。 |
| Builtin 交点与切线 | 选择轮廓组合，在画布上点击或拖动 B。默认两个交叉盒子有四个交点。蓝色和橙色箭头分别表示 A 和 B 的切线，画布下方显示坐标与单位方向。 |
| 同节点双盒独立角度 | 在 Box2D v2 或 v3 调 A 的局部角，比较 A 的实际射线命中点和法线。B 自己的姿态和命中值保持原值。修改共用节点角度时，两盒一起转动。 |

Worker 实验通过 Cocos `WorkerPool` 运行 64 次独立世界的轨迹预测。主场景的步进、同步查询和碰撞回调仍在主线程执行。Worker 往返包含消息传递及首次初始化的成本，请结合页面动画帧和计算耗时一起判断。

## 可选的浏览器回归

保持上面的本地服务运行。在装有 Chrome 和 Node.js 20 或更高版本的环境中，另开终端，从仓库根目录执行以下命令。浏览器测试依赖单独装在忽略提交的构建目录下。

```sh
npm install --prefix build --no-save playwright-core
NODE_PATH="$PWD/build/node_modules" node --test demos/physics-2d/playtest.cjs
```

脚本验证 Builtin 交点和拖动边界、双盒独立角度、复合形状换绑、同规则货运站、狭道辅助开关、求解与撞击阈值、带速方向、轴锁、断裂修复及 Worker 轨迹一致性。可设置 `DEMO_URL` 指向其他本地服务地址。

### 验证 Creator 构建

Creator 预览使用 [基础场景脚本](creator-playtest.cjs) 验证 Builtin、Box2D v2 JS 和 WASM，步骤见 [基础实验说明](README.md)。以下 [Web Mobile 测试脚本](creator-v3-playtest.cjs) 单独验证 Creator 实际构建产物。

1. 选择后端并将上表场景加入 Web Mobile 构建列表，启动场景选 **Physics2DLab**。v3 构建同时勾选 Worker 和 WorkerPool。
2. 在构建输出目录启动 HTTP 服务，设置 `CREATOR_URL` 指向实际地址。在测试项目根目录执行以下命令。
3. 测试 v2 时，分别构建 JS 和 WASM 版本，将命令中的 `PHYSICS_BACKEND` 改为 `box2d` 或 `box2d-wasm`，并指向相应构建。

```sh
CREATOR_URL=http://127.0.0.1:8000/ PHYSICS_BACKEND=box2d-v3 \
  NODE_PATH="$PWD/build/node_modules" node --test demos/physics-2d/creator-v3-playtest.cjs
```

脚本先检查 `selector.id`、扫掠能力和实际下载的 Box2D WASM 文件，再通过 Chrome 触摸控件验证双盒、独立角度、固定步以及两关和 4 个通用实验。v3 还会验证复合刚体换绑、表面材质、关节断裂和 Worker 预测。预期后端与运行后端不同会直接报错。
