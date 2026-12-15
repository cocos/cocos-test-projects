import {
    _decorator,
    builtinResMgr,
    Camera,
    Color,
    Component,
    game,
    Graphics,
    HorizontalTextAlignment,
    Label,
    Layers,
    Material,
    Mesh,
    MeshRenderer,
    Node,
    primitives,
    renderer,
    resources,
    screen,
    thermal,
    UITransform,
    utils,
    Vec3,
    view,
    Widget,
} from 'cc';
import type { EventTouch, ThermalActionEvent, ThermalAutoPolicy, ThermalTier } from 'cc';

const { ccclass } = _decorator;

const PLACEHOLDER = '-';
const REFRESH_FRAMES = 5;
const EMA_ALPHA = 0.1;

/** 首次 enable 的地板：参数页里这两项不可改（config 只在首次生效）。 */
const MIN_SCALE = 0.3;
const MIN_FRAME_RATE = 20;
const WARMUP_SECONDS = 0;

const SCALE_AXIS = [1.00, 0.85, 0.70, 0.30];

/**
 * 所有"人需要调"的尺寸 / 位置 / 字号 / 负载参数都集中在这里。
 * 参数页按画布宽度重排（不整体缩放），字号固定。
 */
const LAYOUT = {
    design: { width: 960, height: 640 },

    status: {
        width: 600,
        margin: 24,
        topMargin: 90,
        padding: 8,
        titleSize: 34,
        titleGap: 4,
        lineHeight: 32,
        fontSize: 26,
        logFontSize: 18,
        logLineHeight: 22,
        logLines: 3,
        labelWidth: 120,
        sectionGap: 0,
        radius: 10,
        background: new Color(0, 0, 0, 150),
        textColor: new Color(235, 240, 245, 255),
        dimColor: new Color(150, 160, 170, 255),
        warnColor: new Color(255, 110, 90, 255),
        /** 升档侧状态文字（蓝） */
        upColor: new Color(111, 168, 220, 255),
    },

    bottom: {
        margin: 24,
        padding: 16,
        height: 60,
        gap: 12,
        fontSize: 28,
        radius: 8,
        background: new Color(0, 0, 0, 150),
        buttonColor: new Color(52, 78, 104, 235),
        buttonTextColor: new Color(240, 245, 250, 255),
    },

    plane: {
        count: 0,
        min: 0,
        max: 16,
        size: 200,
        zStart: -30,
        zStep: 0.15,
    },

    cube: {
        /** 10x10 = 100 个，边长 0.5、间距 0.62（整体跨度约 5.6） */
        side: 10,
        size: 0.5,
        spacing: 0.62,
        span: 5.6,
        /** 整组绕 Y 轴转速（度/秒） */
        spinSpeed: 12,
        /** 只建 8 份材质，按 i % 8 复用 */
        colors: [
            new Color(235, 64, 52, 255),
            new Color(245, 140, 32, 255),
            new Color(250, 214, 48, 255),
            new Color(120, 210, 60, 255),
            new Color(32, 190, 120, 255),
            new Color(90, 160, 255, 255),
            new Color(150, 80, 235, 255),
            new Color(235, 70, 170, 255),
        ],
    },

    camera: {
        clearColor: new Color(40, 44, 52, 255),
    },

    params: {
        margin: 24,
        gap: 12,
        minTrackWidth: 80,
        headerY: 300,
        headerButtonHeight: 40,
        titleSize: 38,
        tabY: 254,
        tabWidth: 200,
        tabHeight: 32,
        tabFontSize: 28,
        firstRowY: 190,
        rowStep: 78,
        rowHeight: 78,
        titleFontSize: 28,
        valueFontSize: 28,
        noteFontSize: 20,
        noteWidth: 110,
        colors: {
            overlay: new Color(10, 12, 16, 170),
            groove: new Color(60, 66, 78, 255),
            accent: new Color(90, 160, 255, 255),
            handle: new Color(240, 245, 250, 255),
            selected: new Color(52, 78, 104, 235),
            unselected: new Color(38, 44, 56, 235),
        },
    },
};

/** 状态面板字段。 */
const STATUS_FIELDS = [
    { key: 'auto', label: 'auto' },
    { key: 'down', label: '降档' },
    { key: 'up', label: '升档' },
    { key: 'tier', label: '档位' },
    { key: 'scale', label: 'scale' },
    { key: 'fps', label: 'fps 目标' },
    { key: 'realFps', label: '实测 fps' },
    { key: 'frameMs', label: '帧时间' },
    { key: 'fsr', label: 'FSR' },
    { key: 'gpu', label: 'GPU 负载' },
];

interface SliderSpec {
    title: string;
    min: number;
    max: number;
    step: number;
    value: number;
    defaultValue: number;
    unit: string;
    warn?: boolean;
    note?: string;
    disabled?: boolean;
    onChange?: (value: number) => void;
}

interface SegmentedSpec {
    title: string;
    options: Array<{ label: string; value: number }>;
    defaultValue: number;
    onChange?: (value: number) => void;
}

interface RowMetrics {
    rowW: number;
    titleX: number;
    titleW: number;
    trackX: number;
    trackW: number;
    valueX: number;
    valueW: number;
    noteX: number;
    noteW: number;
}

interface ControlSpec {
    text: string;
    width: number;
    value?: boolean;
    action?: () => void;
}

/**
 * 自动温控用例：阶段 2 —— 真实接线。
 *
 * - 引擎自动状态机（thermal-auto）：enable → setAutoMode(true) → 阶梯 → 回调 → FSR；
 * - 阶梯按「先锁帧、再降分辨率」构建：帧率地板 / 分辨率地板一改就重建；
 * - 参数页只放运行时可改项（minScale / minFrameRate / 采样窗口不可改）；
 * - 面板的"降档 / 升档"两行由事件 + 策略参数推算（引擎没暴露状态机），分开显示避免互相覆盖。
 */
@ccclass('ThermalAuto')
export class ThermalAuto extends Component {
    private _mainCamera: Camera | null = null;
    private _cubeGroup: Node | null = null;
    private _cubeAngle = 0;

    /** 平面负载 */
    private _planeRoot: Node | null = null;
    private _planeMesh: Mesh | null = null;
    private _planeBaseMat: Material | null = null;
    private _planeNodes: Array<{ node: Node; material: renderer.MaterialInstance }> = [];
    private _layerCount = LAYOUT.plane.count;
    private _pendingLayerCount: number | null = null;

    /** 主页面节点：打开参数页时整体隐藏 */
    private _mainNodes: Node[] = [];
    private _statusValues: Record<string, Label> = {};
    private _logLines: Label[] = [];
    private _logs: string[] = [];
    private _layerLabel: Label | null = null;
    private _notice: Label | null = null;

    /** 参数页 */
    private _paramsRoot: Node | null = null;
    private _tabs: Node[] = [];
    private _tabButtons: Array<{ node: Node; label: Label; graphics: Graphics; text: string }> = [];
    private _previewTitle: Label | null = null;
    private _previewLines: Label[] = [];

    private _canvasWidth = LAYOUT.design.width;
    private _canvasHeight = LAYOUT.design.height;

    /** cc.thermal 是否可用 */
    private _thermalAvailable = false;

    /** 可运行时修改的策略参数（与参数页/事件推算共用） */
    private _policy = {
        triggerPercent: 10,
        // 测试场景默认冷却 0：探针计时从降档那一刻起算，冷却会吃掉一部分探测间隔。
        // 设为 0，测试里"探测间隔设多少，静默就是多少"；要专门测冷却时在参数页调到 10~30s。
        cooldownSeconds: 0,
        spikeCapFactor: 3,
        enableAutoUpgrade: true,
        probeIntervalSeconds: 30,
        recoveryProbeSeconds: 15,
        recoveryBackoffSeconds: 60,
        recoveryBackoffMaxSeconds: 120,
        windowSeconds: 20,
    };

    /** 地板（重建阶梯用） */
    private _fpsFloor = 30;
    private _scaleFloor = 0.70;

    /** 阶段推算用的计时器（秒） */
    private _now = 0;
    private _warmupUntil = 0;
    private _observeUntil = 0;
    /** 本轮观察窗内是否已经发生过降档（失败）；成功结算后才允许清零失败计数 */
    private _observeFailed = false;
    private _cooldownUntil = 0;
    private _backoffUntil = 0;
    private _lastDecisionAt = -20;
    private _lastDownAt = -1e9;
    /** 最近一次"仍超预算"的时刻：地板处引擎会用它重置探针排期，UI 估算下一次试探也要用它 */
    private _lastOverBudgetAt = -1e9;
    private _failCount = 0;

    /** 实测帧时间 / fps */
    private _emaMs = 0;
    private _emaFps = 0;
    private _frame = 0;

    onLoad(): void {
        const canvas = this.node.getComponent(UITransform);
        this._canvasWidth = canvas && canvas.width > 0 ? canvas.width : LAYOUT.design.width;
        this._canvasHeight = canvas && canvas.height > 0 ? canvas.height : LAYOUT.design.height;
        console.log(`[thermal-auto] canvas=${canvas ? canvas.width : 0}x${canvas ? canvas.height : 0} `
            + `visible=${view.getVisibleSize().width}x${view.getVisibleSize().height} `
            + `window=${screen.windowSize.width}x${screen.windowSize.height}`);

        this._thermalAvailable = this._detectThermal();
        this._setupBackground();
        this._buildMainUi();
        this._buildParamsPage();
        this._spawnSceneContent();
        this._loadPlaneMaterial();
        this._fitMainCamera();
        this._setupThermal();
        this._refreshPanel();
        view.on('canvas-resize', this._onCanvasResize, this);
    }

    start(): void {
        this._fitMainCamera();
    }

    onDestroy(): void {
        view.off('canvas-resize', this._onCanvasResize, this);
    }

    update(dt: number): void {
        if (this._cubeGroup) {
            this._cubeAngle = (this._cubeAngle + dt * LAYOUT.cube.spinSpeed) % 360;
            this._cubeGroup.setRotationFromEuler(0, this._cubeAngle, 0);
        }

        if (dt > 0) {
            this._now += dt;
            const ms = dt * 1000;
            if (this._emaMs <= 0) {
                this._emaMs = ms;
            } else {
                this._emaMs += (ms - this._emaMs) * EMA_ALPHA;
            }
            this._emaFps = this._emaMs > 0 ? 1000 / this._emaMs : 0;
        }

        this._frame++;
        if (this._frame % REFRESH_FRAMES === 0) {
            this._refreshPanel();
        }
    }

    private _onCanvasResize(): void {
        this._fitMainCamera();
    }

    // ----------------------------------------------------------------
    // 温控接线
    // ----------------------------------------------------------------

    private _detectThermal(): boolean {
        const api = thermal as unknown as { enable?: unknown } | null | undefined;
        return !!api && typeof api.enable === 'function';
    }

    private _setupThermal(): void {
        if (!this._thermalAvailable) {
            this._log('cc.thermal 不可用：当前包不含 thermal（需勾 thermal-auto），所有温控按钮不生效');
            return;
        }

        // ① 第一次 enable 必须同时给 minScale 与 minFrameRate（config 只在首次生效）。
        thermal.enable({
            minScale: MIN_SCALE,
            minFrameRate: MIN_FRAME_RATE,
            warmupSeconds: WARMUP_SECONDS,
            enableFsr: true,
        });

        // ② 显式进入自动模式（面板显示确定）。
        thermal.setAutoMode(true);

        // ②.5 把面板上的初始策略真正写给引擎（enableAutoUpgrade 默认 false，不写就只降不升）。
        thermal.setAutoPolicy(this._policy);
        this._log('policy 已应用（enableAutoUpgrade=on 等默认值）');

        // ③ 按地板重建阶梯。
        this._applyLadder();

        // ④ 订阅回调。
        thermal.onTierChange((index: number): void => {
            this._log(`tier → ${index}`);
            this._refreshPanel();
        });
        thermal.onAction((event: ThermalActionEvent): void => {
            this._onThermalAction(event);
        });

        // ⑤ 加载 FSR 材质（与手动档共用）。
        resources.load('thermal-manual/builtin-fsr', Material, (err, material): void => {
            if (err || !material) {
                console.error('[thermal-auto] resources.load(thermal-manual/builtin-fsr) failed:', err);
                this._log('FSR 材质加载失败：FSR 退化为普通降采样');
                return;
            }
            thermal.setFsrMaterial(material);
            this._log('FSR 材质已加载（builtin-fsr）');
        });

        this._warmupUntil = this._now + WARMUP_SECONDS;
        this._log(`thermal enabled：minScale=${MIN_SCALE} / minFrameRate=${MIN_FRAME_RATE} / auto`);
    }

    private _onThermalAction(event: ThermalActionEvent): void {
        this._lastDecisionAt = this._now;
        if (event.direction === 'UP') {
            // 上一轮观察窗正常结束（期间没有降档）才算这次试探成功，清零失败计数；
            // 不能每次 UP 都清零，否则退避永远是 60s，看起来没有指数退避。
            if (this._now >= this._observeUntil && !this._observeFailed) {
                this._failCount = 0;
            }
            this._observeUntil = this._now + this._policy.recoveryProbeSeconds;
            this._observeFailed = false;
        } else {
            if (this._now < this._observeUntil) {
                this._observeFailed = true;
                this._failCount++;
                const backoff = Math.min(
                    this._policy.recoveryBackoffSeconds * Math.pow(2, this._failCount - 1),
                    this._policy.recoveryBackoffMaxSeconds,
                );
                this._backoffUntil = this._now + backoff;
            } else {
                this._failCount = 0;
            }
            this._lastDownAt = this._now;
            this._cooldownUntil = this._now + this._policy.cooldownSeconds;
        }
        const reason = event.reason ?? 'auto';
        this._log(`${event.direction} ${event.lever} ${event.from}→${event.to} (${reason})`);
        this._refreshPanel();
    }

    /** 按「先锁帧、再降分辨率」构建阶梯。 */
    private _buildLadder(): ThermalTier[] {
        const tiers: ThermalTier[] = [];
        // 先锁帧：帧率地板 <= 30 时先落到 30fps；地板 60 时只降分辨率，帧率保持 60。
        const lockFps = this._fpsFloor <= 30 ? 30 : 60;
        if (this._fpsFloor <= 30) {
            tiers.push({ frameRate: 30 });
        }
        let lastScale = 1.0;
        for (const scale of SCALE_AXIS) {
            if (scale < 1.0 && scale >= this._scaleFloor) {
                tiers.push({ frameRate: lockFps, scale });
                lastScale = scale;
            }
        }
        if (this._fpsFloor <= 20) {
            tiers.push({ frameRate: 20, scale: lastScale });
        }
        return tiers;
    }

    private _applyLadder(): void {
        if (!this._thermalAvailable) {
            this._log('thermal 不可用，无法重建阶梯');
            return;
        }
        const tiers = this._buildLadder();
        if (tiers.length === 0) {
            this._log(`当前组合（fps 地板 ${this._fpsFloor} / scale 地板 ${this._scaleFloor.toFixed(2)}）无可降档位，阶梯未修改`);
            return;
        }
        thermal.setDowngradeLadder(tiers, { base: { frameRate: 60, scale: 1.0 } });
        this._lastDecisionAt = this._now;
        this._log(`阶梯已重建（${tiers.length + 1} 档）→ 回到 base`);
        this._refreshLadderPreview();
        this._refreshPanel();
    }

    private _setPolicy(patch: ThermalAutoPolicy, label: string): void {
        if (!this._thermalAvailable) {
            this._log('thermal 不可用，策略未生效');
            return;
        }
        thermal.setAutoPolicy(patch);
        this._log(`policy: ${label}`);
        this._refreshPanel();
    }

    private _requireThermal(): boolean {
        if (!this._thermalAvailable) {
            this._log('thermal 不可用，操作被忽略');
            return false;
        }
        return true;
    }

    // ----------------------------------------------------------------
    // 业务负载：平面层数
    // ----------------------------------------------------------------

    private applyLayerCount(count: number): void {
        if (!this._planeRoot || !this._planeMesh) {
            return;
        }
        const target = Math.min(LAYOUT.plane.max, Math.max(LAYOUT.plane.min, Math.floor(count)));
        if (target > this._planeNodes.length && !this._planeBaseMat) {
            this._pendingLayerCount = target;
            this._log('热材质尚未加载完成，加载完成后自动应用层数');
            return;
        }
        this._pendingLayerCount = null;
        while (this._planeNodes.length < target) {
            const index = this._planeNodes.length;
            const material = this._makePlaneInstance(target);
            if (!material) {
                return;
            }
            const node = new Node(`Plane${index}`);
            node.layer = Layers.Enum.DEFAULT;
            node.setPosition(0, 0, LAYOUT.plane.zStart - index * LAYOUT.plane.zStep);
            const meshRenderer = node.addComponent(MeshRenderer);
            meshRenderer.mesh = this._planeMesh;
            meshRenderer.setMaterial(material, 0);
            this._planeRoot.addChild(node);
            this._planeNodes.push({ node, material });
        }
        while (this._planeNodes.length > target) {
            const item = this._planeNodes.pop();
            if (!item) {
                break;
            }
            item.node.destroy();
            item.material.destroy();
        }
        this._layerCount = target;
        this._updateTint();
        if (this._layerLabel) {
            this._layerLabel.string = `${target} 层`;
        }
        this._log(`layer = ${target}`);
        this._refreshPanel();
    }

    // ----------------------------------------------------------------
    // 主页面控件
    // ----------------------------------------------------------------

    private _changeLayer(delta: number): void {
        this.applyLayerCount(this._layerCount + delta);
    }

    // ----------------------------------------------------------------
    // 3D
    // ----------------------------------------------------------------

    private _setupBackground(): void {
        const scene = this.node.scene;
        if (!scene) {
            return;
        }
        if (scene.globals?.skybox) {
            scene.globals.skybox.enabled = false;
        }
        const cameras = scene.getComponentsInChildren(Camera);
        const mainCamera = cameras.find((camera) => camera.projection === Camera.ProjectionType.PERSPECTIVE
            && (camera.visibility & Layers.Enum.DEFAULT) !== 0) ?? null;
        if (!mainCamera) {
            console.error('[thermal-auto] main 3D camera not found; background skipped');
            return;
        }
        this._mainCamera = mainCamera;
        mainCamera.clearColor = LAYOUT.camera.clearColor;
    }

    private _spawnSceneContent(): void {
        const scene = this.node.scene;
        if (!scene) {
            return;
        }
        const root = new Node('ThermalAutoScene');
        root.layer = Layers.Enum.DEFAULT;
        scene.addChild(root);
        this._planeRoot = root;
        this._planeMesh = this._createQuadMesh();
        this._spawnCubes(root);
        this.applyLayerCount(LAYOUT.plane.count);
    }

    /** 10x10 立方体阵列：只建 8 份材质按 i % 8 复用，整组绕 Y 自转。 */
    private _spawnCubes(root: Node): void {
        const C = LAYOUT.cube;
        const mesh = utils.createMesh(primitives.box({ width: C.size, height: C.size, length: C.size }));
        const materials: Material[] = [];
        for (const color of C.colors) {
            const material = this._makeMaterial(color);
            if (!material) {
                return;
            }
            materials.push(material);
        }
        const group = new Node('CubeGrid');
        group.layer = Layers.Enum.DEFAULT;
        group.setPosition(0, 0, 0);
        const half = (C.side - 1) / 2;
        for (let i = 0; i < C.side * C.side; i++) {
            const gx = i % C.side;
            const gy = Math.floor(i / C.side);
            const node = new Node(`Cube${i}`);
            node.layer = Layers.Enum.DEFAULT;
            node.setPosition((gx - half) * C.spacing, (gy - half) * C.spacing, 0);
            const renderer = node.addComponent(MeshRenderer);
            renderer.mesh = mesh;
            renderer.setMaterial(materials[i % materials.length], 0);
            group.addChild(node);
        }
        root.addChild(group);
        this._cubeGroup = group;
    }

    private _createQuadMesh(): Mesh {
        const half = LAYOUT.plane.size / 2;
        return utils.createMesh({
            positions: [
                -half, -half, 0,
                half, -half, 0,
                half, half, 0,
                -half, half, 0,
            ],
            normals: [
                0, 0, 1,
                0, 0, 1,
                0, 0, 1,
                0, 0, 1,
            ],
            uvs: [
                0, 0,
                1, 0,
                1, 1,
                0, 1,
            ],
            indices: [0, 1, 2, 0, 2, 3],
            minPos: new Vec3(-half, -half, 0),
            maxPos: new Vec3(half, half, 0),
        });
    }

    private _makeMaterial(color: Color): Material | null {
        const base = builtinResMgr.get<Material>('missing-material') as Material | null;
        if (!base) {
            console.error('[thermal-auto] builtin material "missing-material" is unavailable; 3D skipped');
            return null;
        }
        const material = new Material();
        material.copy(base);
        material.setProperty('mainColor', color);
        if (!material.passes || material.passes.length === 0) {
            console.error('[thermal-auto] material has no passes (copy of missing-material failed); 3D skipped');
            return null;
        }
        return material;
    }

    /** 异步加载压测工程同款热材质（Mat_HeatShader3D）；加载前不允许增加层数。 */
    private _loadPlaneMaterial(): void {
        resources.load('thermal-auto/Mat_HeatShader3D', Material, (err, material): void => {
            if (err || !material) {
                console.error('[thermal-auto] resources.load(thermal-auto/Mat_HeatShader3D) failed:', err);
                this._log('热材质加载失败：GPU 负载层不可用');
                return;
            }
            this._planeBaseMat = material;
            this._log('热材质已加载（Mat_HeatShader3D）');
            const pending = this._pendingLayerCount;
            this._pendingLayerCount = null;
            if (pending !== null) {
                this.applyLayerCount(pending);
            } else if (this._layerCount > 0) {
                this.applyLayerCount(this._layerCount);
            }
        });
    }

    /**
     * 每层一个材质实例：.mtl 原本 depthTest:false（压测工程为压满全屏片元），
     * 这里覆盖成 true，让立方体挡住它背后那几个像素（保住 FSR 判据），
     * 代价约 5~10% 片元量，其余与压测工程一致。
     */
    private _makePlaneInstance(targetCount: number): renderer.MaterialInstance | null {
        if (!this._planeBaseMat) {
            return null;
        }
        const inst = new renderer.MaterialInstance({ parent: this._planeBaseMat });
        inst.overridePipelineStates({
            depthStencilState: { depthTest: true, depthWrite: false },
        });
        inst.setProperty('heatTint', this._tintForCount(targetCount));
        if (!inst.passes || inst.passes.length === 0) {
            console.error('[thermal-auto] plane material has no passes; planes skipped');
            return null;
        }
        return inst;
    }

    /** 层数 → 颜色（照抄压测工程 Load 模式；alpha 按层数做叠加补偿）。 */
    private _tintForCount(n: number): Color {
        const count = Math.max(1, n);
        const p = Math.min(1, Math.max(0, (count - 1) / 7));
        const r = Math.round(40 + 215 * p);
        const g = Math.round(120 - 95 * p);
        const b = Math.round(255 - 220 * p);
        const a = Math.round(Math.min(255, Math.max(8, (0.45 + 0.33 * p) * 255 / count)));
        return new Color(r, g, b, a);
    }

    /** 增删节点后统一刷新 tint（幂等；0 层时循环为空）。 */
    private _updateTint(): void {
        const tint = this._tintForCount(this._layerCount);
        for (const item of this._planeNodes) {
            item.material.setProperty('heatTint', tint);
        }
    }

    private _fitMainCamera(): void {
        const camera = this._mainCamera;
        if (!camera) {
            return;
        }
        const halfExtent = LAYOUT.cube.span / 2 + 0.25;
        const halfV = Math.tan(camera.fov * Math.PI / 180 / 2);
        const halfH = halfV * this._screenAspect();
        if (!(halfV > 0) || !(halfH > 0)) {
            return;
        }
        const dist = Math.max(halfExtent / halfH, halfExtent / halfV) * 1.2;
        camera.node.setPosition(0, 0, dist);
    }

    private _screenAspect(): number {
        const size = screen.windowSize;
        if (size && size.width > 0 && size.height > 0) {
            return size.width / size.height;
        }
        const visible = view.getVisibleSize();
        if (visible.width > 0 && visible.height > 0) {
            return visible.width / visible.height;
        }
        return 1.6;
    }

    // ----------------------------------------------------------------
    // 主页面 UI
    // ----------------------------------------------------------------

    private _buildMainUi(): void {
        const status = this._buildStatusPanel();
        const bar = this._buildBottomBar();
        this._mainNodes = [status, bar];
    }

    private _buildStatusPanel(): Node {
        const S = LAYOUT.status;
        const noticeHeight = this._thermalAvailable ? 0 : S.logLineHeight;
        const height = S.padding * 2
            + S.titleSize + S.titleGap
            + noticeHeight
            + STATUS_FIELDS.length * S.lineHeight
            + S.sectionGap
            + S.logLineHeight
            + S.logLines * S.logLineHeight;
        const panel = this._createPanel('StatusPanel', S.width, height, S.background, S.radius);
        this._addWidget(panel, { top: S.topMargin, left: S.margin });

        const left = -S.width / 2 + S.padding;
        let cursor = height / 2 - S.padding;
        this._addLabel(panel, '自动温控 · 状态', left, cursor - S.titleSize / 2, S.titleSize, S.textColor, S.width - S.padding * 2);
        cursor -= S.titleSize + S.titleGap;

        if (!this._thermalAvailable) {
            this._notice = this._addLabel(
                panel, '当前包不含 thermal（需勾 thermal-auto）', left, cursor - S.logLineHeight / 2,
                S.logFontSize, S.warnColor, S.width - S.padding * 2,
            );
            cursor -= S.logLineHeight;
        }

        for (const field of STATUS_FIELDS) {
            const y = cursor - S.lineHeight / 2;
            this._addLabel(panel, field.label, left, y, S.fontSize, S.dimColor, S.labelWidth);
            const value = this._addLabel(
                panel, PLACEHOLDER, left + S.labelWidth, y, S.fontSize, S.textColor,
                S.width - S.padding * 2 - S.labelWidth,
            );
            this._statusValues[field.key] = value;
            cursor -= S.lineHeight;
        }

        cursor -= S.sectionGap;
        this._addLabel(panel, '── 动作日志 ──', left, cursor - S.logLineHeight / 2, S.logFontSize, S.dimColor, S.width - S.padding * 2);
        cursor -= S.logLineHeight;
        for (let i = 0; i < S.logLines; i++) {
            const line = this._addLabel(
                panel, `${i + 1}. ${PLACEHOLDER}`, left, cursor - S.logLineHeight / 2,
                S.logFontSize, S.dimColor, S.width - S.padding * 2,
            );
            this._logLines.push(line);
            cursor -= S.logLineHeight;
        }
        return panel;
    }

    private _buildBottomBar(): Node {
        const B = LAYOUT.bottom;
        const barWidth = Math.max(1, this._canvasWidth - B.margin * 2);
        const available = Math.max(1, barWidth - B.padding * 2);
        const controls: ControlSpec[] = [
            { text: '负载 −', width: 96, action: (): void => this._changeLayer(-1) },
            { text: `${this._layerCount} 层`, width: 96, value: true },
            { text: '负载 +', width: 96, action: (): void => this._changeLayer(1) },
            { text: '参数 ⚙', width: 130, action: (): void => this._openParams() },
            { text: '还原', width: 100, action: (): void => this._restoreScene() },
        ];
        const rows: ControlSpec[][] = [];
        let row: ControlSpec[] = [];
        let rowWidth = 0;
        for (const control of controls) {
            const nextWidth = row.length === 0 ? control.width : rowWidth + B.gap + control.width;
            if (row.length > 0 && nextWidth > available) {
                rows.push(row);
                row = [control];
                rowWidth = control.width;
            } else {
                row.push(control);
                rowWidth = nextWidth;
            }
        }
        if (row.length > 0) {
            rows.push(row);
        }

        const height = B.padding * 2 + rows.length * B.height + (rows.length - 1) * B.gap;
        const bar = this._createPanel('BottomBar', barWidth, height, B.background, B.radius);
        this._addWidget(bar, { bottom: B.margin, left: B.margin, right: B.margin });

        const contentHeight = rows.length * B.height + (rows.length - 1) * B.gap;
        const top = contentHeight / 2;
        for (let r = 0; r < rows.length; r++) {
            const items = rows[r];
            const total = items.reduce((sum, c) => sum + c.width, 0) + (items.length - 1) * B.gap;
            let x = -total / 2;
            const y = top - B.height / 2 - r * (B.height + B.gap);
            for (const control of items) {
                const centerX = x + control.width / 2;
                if (control.value) {
                    const label = this._addLabel(bar, control.text, centerX, y, B.fontSize, LAYOUT.status.dimColor, control.width, HorizontalTextAlignment.CENTER, 0.5);
                    this._layerLabel = label;
                } else {
                    const button = this._makeButton(bar, control.text, (): void => {
                        control.action?.();
                    }, control.width);
                    button.setPosition(centerX, y, 0);
                }
                x += control.width + B.gap;
            }
        }
        return bar;
    }

    // ----------------------------------------------------------------
    // 参数页
    // ----------------------------------------------------------------

    private _buildParamsPage(): Node {
        const P = LAYOUT.params;
        const root = this._createUINode('ParamsRoot', 0, 0, this.node);
        this._addWidget(root, { top: 0, right: 0, bottom: 0, left: 0 });
        const graphics = root.addComponent(Graphics);
        const drawBackground = (): void => {
            const transform = root.getComponent(UITransform);
            if (!transform) {
                return;
            }
            graphics.clear();
            graphics.fillColor = P.colors.overlay;
            graphics.rect(-transform.width / 2, -transform.height / 2, transform.width, transform.height);
            graphics.fill();
        };
        root.on(Node.EventType.SIZE_CHANGED, (): void => {
            drawBackground();
        }, this);
        drawBackground();
        root.active = false;
        this._paramsRoot = root;

        const width = this._canvasWidth;
        const back = this._makeButton(root, '← 返回', (): void => this._closeParams(), 110, P.headerButtonHeight);
        back.setPosition(-width / 2 + P.margin + 55, P.headerY, 0);
        this._addLabel(root, '温控参数', 0, P.headerY, P.titleSize, LAYOUT.status.textColor, 360, HorizontalTextAlignment.CENTER, 0.5);
        const reset = this._makeButton(root, '仅重置参数', (): void => this._resetDefaults(), 170, P.headerButtonHeight);
        reset.setPosition(width / 2 - P.margin - 85, P.headerY, 0);

        this._makeTabButton(root, '降档', 0, -(P.tabWidth + 10));
        this._makeTabButton(root, '升档', 1, 0);
        this._makeTabButton(root, '画质下限', 2, P.tabWidth + 10);

        this._tabs = [
            this._createUINode('TabDowngrade', width, 500, root),
            this._createUINode('TabUpgrade', width, 500, root),
            this._createUINode('TabFloor', width, 500, root),
        ];

        // 页 1：降档
        const tab1Rows = P.firstRowY;
        this._createSlider(this._tabs[0], tab1Rows, {
            title: '平面层数', min: 0, max: 16, step: 1, value: this._layerCount, defaultValue: LAYOUT.plane.count, unit: ' 层',
            onChange: (v): void => this.applyLayerCount(v),
        });
        this._createSlider(this._tabs[0], tab1Rows - P.rowStep, {
            title: '触发阈值', min: 1, max: 100, step: 1, value: this._policy.triggerPercent, defaultValue: 10, unit: '%',
            onChange: (v): void => {
                this._policy.triggerPercent = v;
                this._setPolicy({ triggerPercent: v }, `triggerPercent = ${v}`);
            },
        });
        this._createSlider(this._tabs[0], tab1Rows - P.rowStep * 2, {
            title: '冷却时间', min: 0, max: 60, step: 1, value: this._policy.cooldownSeconds, defaultValue: 0, unit: ' s',
            onChange: (v): void => {
                this._policy.cooldownSeconds = v;
                this._setPolicy({ cooldownSeconds: v }, `cooldownSeconds = ${v}`);
            },
        });
        this._createSlider(this._tabs[0], tab1Rows - P.rowStep * 3, {
            title: '单帧钳制', min: 1, max: 10, step: 1, value: this._policy.spikeCapFactor, defaultValue: 3, unit: ' x',
            disabled: true, warn: true, note: '需重启场景',
        });
        this._createSlider(this._tabs[0], tab1Rows - P.rowStep * 4, {
            title: '采样窗口', min: 5, max: 60, step: 5, value: 20, defaultValue: 20, unit: ' s',
            disabled: true, warn: true, note: '需重启场景',
        });

        // 页 2：升档
        const tab2Rows = P.firstRowY;
        this._createSegmented(this._tabs[1], tab2Rows, {
            title: '自动升档',
            options: [{ label: 'on', value: 1 }, { label: 'off', value: 0 }],
            defaultValue: 1,
            onChange: (v): void => {
                this._policy.enableAutoUpgrade = v === 1;
                this._setPolicy({ enableAutoUpgrade: v === 1 }, `enableAutoUpgrade = ${v === 1}`);
            },
        });
        this._createSlider(this._tabs[1], tab2Rows - P.rowStep, {
            title: '探测间隔', min: 5, max: 600, step: 5, value: this._policy.probeIntervalSeconds, defaultValue: 30, unit: ' s',
            onChange: (v): void => {
                this._policy.probeIntervalSeconds = v;
                this._setPolicy({ probeIntervalSeconds: v }, `probeIntervalSeconds = ${v}`);
            },
        });
        this._createSlider(this._tabs[1], tab2Rows - P.rowStep * 2, {
            title: '观察窗', min: 5, max: 60, step: 1, value: this._policy.recoveryProbeSeconds, defaultValue: 15, unit: ' s',
            onChange: (v): void => {
                this._policy.recoveryProbeSeconds = v;
                this._setPolicy({ recoveryProbeSeconds: v }, `recoveryProbeSeconds = ${v}`);
            },
        });
        this._createSlider(this._tabs[1], tab2Rows - P.rowStep * 3, {
            title: '退避基数', min: 5, max: 600, step: 5, value: this._policy.recoveryBackoffSeconds, defaultValue: 60, unit: ' s',
            onChange: (v): void => {
                this._policy.recoveryBackoffSeconds = v;
                this._setPolicy({ recoveryBackoffSeconds: v }, `recoveryBackoffSeconds = ${v}`);
            },
        });
        this._createSlider(this._tabs[1], tab2Rows - P.rowStep * 4, {
            title: '退避上限', min: 60, max: 3600, step: 30, value: this._policy.recoveryBackoffMaxSeconds, defaultValue: 120, unit: ' s',
            onChange: (v): void => {
                this._policy.recoveryBackoffMaxSeconds = v;
                this._setPolicy({ recoveryBackoffMaxSeconds: v }, `recoveryBackoffMaxSeconds = ${v}`);
            },
        });

        // 页 3：画质下限
        const tab3Rows = P.firstRowY;
        this._createSegmented(this._tabs[2], tab3Rows, {
            title: '帧率地板',
            options: [{ label: '60（只降分辨率）', value: 60 }, { label: '30', value: 30 }, { label: '20', value: 20 }],
            defaultValue: 30,
            onChange: (v): void => {
                this._fpsFloor = v;
                this._applyLadder();
            },
        });
        this._createSegmented(this._tabs[2], tab3Rows - P.rowStep, {
            title: '分辨率地板',
            options: [
                { label: '1.00', value: 1.00 },
                { label: '0.85', value: 0.85 },
                { label: '0.70', value: 0.70 },
                { label: '0.30', value: 0.30 },
            ],
            defaultValue: 0.70,
            onChange: (v): void => {
                this._scaleFloor = v;
                this._applyLadder();
            },
        });
        this._createSegmented(this._tabs[2], tab3Rows - P.rowStep * 2, {
            title: 'FSR',
            options: [{ label: 'on', value: 1 }, { label: 'off', value: 0 }],
            defaultValue: 1,
            onChange: (v): void => {
                if (!this._requireThermal()) {
                    return;
                }
                thermal.setFsrEnabled(v === 1);
                const scale = thermal.getShadingScale();
                const note = scale >= 0.999 ? '（scale=1.00 时无视觉变化属正常）' : '';
                this._log(`FSR ${v === 1 ? 'on' : 'off'}${note}`);
                this._refreshPanel();
            },
        });
        this._buildLadderPreview(this._tabs[2]);

        this._selectTab(0);
        return root;
    }

    /** 页 3 底部的只读阶梯预览。 */
    private _buildLadderPreview(parent: Node): void {
        const P = LAYOUT.params;
        const rowW = Math.max(240, this._canvasWidth - P.margin * 2);
        const preview = this._createUINode('LadderPreview', rowW, 260, parent);
        const titleY = P.firstRowY - P.rowStep * 3 - 10;
        const left = -rowW / 2;
        this._previewTitle = this._addLabel(preview, '当前阶梯（-）', left, titleY, 16, LAYOUT.status.textColor, rowW);
        this._previewLines = [];
        for (let i = 0; i < 8; i++) {
            const line = this._addLabel(preview, '', left, titleY - 24 * (i + 1), 15, LAYOUT.status.textColor, rowW);
            this._previewLines.push(line);
        }
        this._refreshLadderPreview();
    }

    private _refreshLadderPreview(): void {
        if (!this._previewTitle) {
            return;
        }
        if (!this._thermalAvailable) {
            this._previewTitle.string = '当前阶梯（-）';
            for (const line of this._previewLines) {
                line.string = '';
            }
            return;
        }
        const ladder = thermal.getDowngradeLadder();
        const maxTier = Math.max(0, ladder.length - 1);
        this._previewTitle.string = `当前阶梯（${maxTier} 档）`;
        for (let i = 0; i < this._previewLines.length; i++) {
            if (i >= ladder.length) {
                this._previewLines[i].string = '';
                continue;
            }
            const tier = ladder[i];
            const fps = tier.frameRate ?? '-';
            const scale = (tier.scale ?? 1).toFixed(2);
            this._previewLines[i].string = `[${i}] ${fps} fps · ${scale}${i === 0 ? '  base' : ''}`;
        }
    }

    /** 主栏「还原」：参数/层数/FSR 回默认，强制回 base 并解除暂停，日志只留一行。 */
    private _restoreScene(): void {
        if (!this._requireThermal()) {
            return;
        }
        this._resetDefaults();
        // 计时器一起复位，避免还原后还显示上一轮的退避/观察窗。
        this._lastDownAt = -1e9;
        this._lastOverBudgetAt = -1e9;
        this._failCount = 0;
        this._observeUntil = 0;
        this._observeFailed = false;
        this._backoffUntil = 0;
        this._cooldownUntil = 0;
        this._lastDecisionAt = -20;
        thermal.restore();
        // restore 会把 FSR 还原到 enable 前的状态，这里再按默认打开。
        thermal.setFsrEnabled(true);
        this._logs = [];
        this._log('已还原：0 层 / 默认参数 / 回 base（60fps · 1.00）');
        this._refreshPanel();
    }

    private _resetDefaults(): void {
        if (!this._thermalAvailable) {
            this._log('thermal 不可用，无法恢复默认');
            return;
        }
        const D = {
            triggerPercent: 10,
            cooldownSeconds: 0,
            spikeCapFactor: 3,
            probeIntervalSeconds: 30,
            recoveryProbeSeconds: 15,
            recoveryBackoffSeconds: 60,
            recoveryBackoffMaxSeconds: 120,
            enableAutoUpgrade: true,
        };
        // 先改回默认值：参数页重建时滑杆/分段的初始值从这里读。
        this._policy = { ...D, windowSeconds: 20 };
        this._fpsFloor = 30;
        this._scaleFloor = 0.70;

        thermal.setAutoPolicy(D);
        this.applyLayerCount(LAYOUT.plane.count);
        thermal.setFsrEnabled(true);
        this._applyLadder();

        const wasOpen = !!this._paramsRoot && this._paramsRoot.active;
        this._rebuildParamsPage(wasOpen);
        this._refreshPanel();
        this._log('已恢复默认（policy / 地板 / 层数 / FSR）');
    }

    /** 销毁并重建参数页；open = 保持当前打开状态。 */
    private _rebuildParamsPage(open: boolean): void {
        if (this._paramsRoot) {
            this._paramsRoot.destroy();
            this._paramsRoot = null;
        }
        this._tabs = [];
        this._tabButtons = [];
        this._previewTitle = null;
        this._previewLines = [];
        const rebuilt = this._buildParamsPage();
        if (open) {
            rebuilt.active = true;
        }
        if (!open) {
            for (const node of this._mainNodes) {
                node.active = true;
            }
        }
    }

    private _rowMetrics(hasNote: boolean): RowMetrics {
        const P = LAYOUT.params;
        const rowW = Math.max(240, this._canvasWidth - P.margin * 2);
        const titleW = Math.min(200, Math.max(140, Math.round(rowW * 0.24)));
        const valueW = Math.min(150, Math.max(100, Math.round(rowW * 0.15)));
        const noteW = hasNote ? P.noteWidth : 0;
        const left = -rowW / 2;
        const right = rowW / 2;
        const titleX = left;
        const valueX = right - valueW;
        const noteX = valueX - noteW;
        const trackLeft = titleX + titleW + P.gap;
        const trackRight = (hasNote ? noteX : valueX) - P.gap;
        const trackW = Math.max(P.minTrackWidth, trackRight - trackLeft);
        return {
            rowW,
            titleX,
            titleW,
            trackX: trackLeft + trackW / 2,
            trackW,
            valueX,
            valueW,
            noteX,
            noteW,
        };
    }

    private _openParams(): void {
        if (!this._paramsRoot) {
            return;
        }
        this._paramsRoot.active = true;
        for (const node of this._mainNodes) {
            node.active = false;
        }
    }

    private _closeParams(): void {
        if (!this._paramsRoot) {
            return;
        }
        this._paramsRoot.active = false;
        for (const node of this._mainNodes) {
            node.active = true;
        }
    }

    private _makeTabButton(parent: Node, text: string, index: number, x: number): void {
        const P = LAYOUT.params;
        const node = this._createUINode('Tab', P.tabWidth, P.tabHeight, parent);
        node.setPosition(x, P.tabY, 0);
        const graphics = node.addComponent(Graphics);
        const label = this._addLabel(node, text, 0, 0, P.tabFontSize, LAYOUT.status.textColor, P.tabWidth - 12, HorizontalTextAlignment.CENTER, 0.5);
        this._tabButtons.push({ node, label, graphics, text });
        node.on(Node.EventType.TOUCH_END, (): void => {
            this._selectTab(index);
        }, this);
    }

    private _selectTab(index: number): void {
        const P = LAYOUT.params;
        for (let i = 0; i < this._tabs.length; i++) {
            this._tabs[i].active = i === index;
        }
        for (let i = 0; i < this._tabButtons.length; i++) {
            const button = this._tabButtons[i];
            const selected = i === index;
            button.graphics.clear();
            button.graphics.fillColor = selected ? P.colors.selected : P.colors.unselected;
            button.graphics.roundRect(-P.tabWidth / 2, -P.tabHeight / 2, P.tabWidth, P.tabHeight, 8);
            button.graphics.fill();
            button.label.color = selected ? LAYOUT.status.textColor : LAYOUT.status.dimColor;
        }
        if (index === 2) {
            this._refreshLadderPreview();
        }
    }

    private _createSlider(parent: Node, y: number, spec: SliderSpec): void {
        const P = LAYOUT.params;
        const metrics = this._rowMetrics(!!spec.note);
        const row = this._createUINode(`Slider_${spec.title}`, metrics.rowW, P.rowHeight, parent);
        row.setPosition(0, y, 0);
        this._addLabel(row, spec.warn ? `${spec.title} ⚠` : spec.title, metrics.titleX, 0, P.titleFontSize, LAYOUT.status.textColor, metrics.titleW);

        const track = this._createUINode('Track', metrics.trackW, P.rowHeight, row);
        track.setPosition(metrics.trackX, 0, 0);
        const graphics = track.addComponent(Graphics);
        const valueLabel = this._addLabel(row, '', metrics.valueX, 0, P.valueFontSize, LAYOUT.status.textColor, metrics.valueW);
        if (spec.note) {
            this._addLabel(row, spec.note, metrics.noteX, 0, P.noteFontSize, LAYOUT.status.dimColor, metrics.noteW);
        }

        const width = metrics.trackW;
        const range = spec.max - spec.min;
        let value = spec.value;
        let notified = spec.value;

        const redraw = (): void => {
            const t = range > 0 ? (value - spec.min) / range : 0;
            const handleX = -width / 2 + t * width;
            graphics.clear();
            graphics.fillColor = spec.disabled ? LAYOUT.status.dimColor : P.colors.groove;
            graphics.roundRect(-width / 2, -3, width, 6, 3);
            graphics.fill();
            if (!spec.disabled && handleX > -width / 2) {
                graphics.fillColor = P.colors.accent;
                graphics.roundRect(-width / 2, -3, handleX + width / 2, 6, 3);
                graphics.fill();
            }
            graphics.fillColor = spec.disabled ? LAYOUT.status.dimColor : P.colors.handle;
            graphics.circle(handleX, 0, 11);
            graphics.fill();
        };

        const setValue = (raw: number): void => {
            const clamped = Math.min(spec.max, Math.max(spec.min, raw));
            const steps = range > 0 ? Math.round((clamped - spec.min) / spec.step) : 0;
            value = Math.min(spec.max, Math.max(spec.min, spec.min + steps * spec.step));
            value = Number(value.toFixed(4));
            if (spec.disabled) {
                valueLabel.string = `${value}${spec.unit}（固定）`;
            } else {
                const dirty = Math.abs(value - spec.defaultValue) > 1e-6;
                valueLabel.string = `${value}${spec.unit}${dirty ? ' *' : ''}`;
            }
            redraw();
        };

        const commit = (): void => {
            if (value !== notified) {
                notified = value;
                spec.onChange?.(value);
            }
        };

        const onTouch = (event: EventTouch): void => {
            const transform = track.getComponent(UITransform);
            if (!transform) {
                return;
            }
            const ui = event.getUILocation();
            const local = transform.convertToNodeSpaceAR(new Vec3(ui.x, ui.y, 0));
            const t = Math.min(1, Math.max(0, (local.x + width / 2) / width));
            setValue(spec.min + t * range);
            commit();
        };
        if (!spec.disabled) {
            track.on(Node.EventType.TOUCH_START, onTouch, this);
            track.on(Node.EventType.TOUCH_MOVE, onTouch, this);
        }

        setValue(spec.value);
    }

    private _createSegmented(parent: Node, y: number, spec: SegmentedSpec): void {
        const P = LAYOUT.params;
        const metrics = this._rowMetrics(false);
        const row = this._createUINode(`Seg_${spec.title}`, metrics.rowW, P.rowHeight, parent);
        row.setPosition(0, y, 0);
        this._addLabel(row, spec.title, metrics.titleX, 0, P.titleFontSize, LAYOUT.status.textColor, metrics.titleW);

        const gap = 8;
        const count = spec.options.length;
        // 文案长度决定按钮宽度（“60（只降分辨率）”这种长选项需要更宽），总宽超出轨道时等比压缩。
        const widths = spec.options.map((option) => Math.max(88, Math.min(240, Math.round(option.label.length * P.valueFontSize * 0.95) + 16)));
        let total = widths.reduce((sum, w) => sum + w, 0) + gap * (count - 1);
        if (total > metrics.trackW) {
            const scale = metrics.trackW / total;
            for (let i = 0; i < widths.length; i++) {
                widths[i] = Math.max(56, Math.floor(widths[i] * scale));
            }
            total = widths.reduce((sum, w) => sum + w, 0) + gap * (count - 1);
        }
        let x = metrics.trackX - total / 2;
        const items: Array<{ graphics: Graphics; label: Label; value: number; width: number }> = [];
        let selected = spec.defaultValue;

        const paint = (): void => {
            for (const item of items) {
                const on = item.value === selected;
                item.graphics.clear();
                item.graphics.fillColor = on ? P.colors.selected : P.colors.unselected;
                item.graphics.roundRect(-item.width / 2, -16, item.width, 32, 8);
                item.graphics.fill();
                item.label.color = on ? LAYOUT.status.textColor : LAYOUT.status.dimColor;
            }
        };

        for (let i = 0; i < spec.options.length; i++) {
            const option = spec.options[i];
            const optionW = widths[i];
            const centerX = x + optionW / 2;
            const node = this._createUINode('SegOption', optionW, 32, row);
            node.setPosition(centerX, 0, 0);
            const graphics = node.addComponent(Graphics);
            const label = this._addLabel(node, option.label, 0, 0, P.valueFontSize, LAYOUT.status.textColor, optionW - 6, HorizontalTextAlignment.CENTER, 0.5);
            items.push({ graphics, label, value: option.value, width: optionW });
            node.on(Node.EventType.TOUCH_END, (): void => {
                selected = option.value;
                paint();
                spec.onChange?.(option.value);
            }, this);
            x += optionW + gap;
        }
        paint();
    }

    // ----------------------------------------------------------------
    // 面板刷新
    // ----------------------------------------------------------------

    private _refreshPanel(): void {
        const S = LAYOUT.status;
        if (!this._thermalAvailable) {
            for (const field of STATUS_FIELDS) {
                this._setField(field.key, '—');
            }
            if (this._notice) {
                this._notice.string = '当前包不含 thermal（需勾 thermal-auto）';
                this._notice.color = S.warnColor;
            }
            return;
        }

        const mode = thermal.getMode();
        const ladder = thermal.getDowngradeLadder();
        const maxTier = ladder.length > 0 ? ladder.length - 1 : 0;
        const tier = Math.max(0, thermal.getTier());

        this._setField('auto', mode);
        // 降档 / 升档分开显示：退避期里仍可能发生降档，合在一个"阶段"里必然互相打架。
        // 超预算的每一拍，引擎都会把"下一次试探"推到 probeInterval 之后（哪怕在地板降不动），
        // 所以 UI 也要记住最近一次超预算时刻，否则会拿很旧的 DOWN 算出"≤1s"。
        if (this._isOverBudget()) {
            this._lastOverBudgetAt = this._now;
        }
        const down = this._describeDownPhase();
        const up = this._describeUpPhase();
        const colorOf = (side: 'down' | 'up' | 'idle'): Color => (side === 'up'
            ? LAYOUT.status.upColor
            : (side === 'down' ? LAYOUT.status.warnColor : LAYOUT.status.textColor));
        for (const key of ['down', 'up']) {
            const label = this._statusValues[key];
            if (label) {
                label.enableWrapText = false;
                label.overflow = Label.Overflow.SHRINK;
            }
        }
        this._setField('down', down.text, false, colorOf(down.side));
        this._setField('up', up.text, false, colorOf(up.side));
        this._setField('tier', `${tier} / ${maxTier}`);
        this._setField('scale', thermal.getShadingScale().toFixed(2));
        const targetFps = Number(game.frameRate) || 1;
        this._setField('fps', `${targetFps}`);
        this._setField('realFps', this._emaFps > 0 ? this._emaFps.toFixed(1) : PLACEHOLDER);

        const budget = 1000 / Math.max(1, targetFps);
        if (this._emaMs > 0) {
            const over = (this._emaMs / budget - 1) * 100;
            this._setField('frameMs', `${this._emaMs.toFixed(1)}/${budget.toFixed(1)}ms  +${over.toFixed(0)}%`, over > this._policy.triggerPercent);
        } else {
            this._setField('frameMs', PLACEHOLDER);
        }

        this._setField('fsr', thermal.isFsrEnabled() ? 'on' : 'off');
        this._setField('gpu', `${this._layerCount} 层`);

    }

    /**
     * 降档侧状态：预热 / 冷却 / 采样 / 地板。
     * 和升档侧分开显示：退避期里仍可能发生降档，合成一个"阶段"必然互相覆盖。
     */
    private _describeDownPhase(): { text: string; side: 'down' | 'idle' } {
        const now = this._now;
        const left = (until: number): number => Math.max(1, Math.ceil(until - now));
        if (now < this._warmupUntil) {
            return { text: `预热 ${left(this._warmupUntil)}s`, side: 'idle' };
        }
        if (now < this._cooldownUntil) {
            return { text: `冷却 ${left(this._cooldownUntil)}s`, side: 'down' };
        }
        const ladder = thermal.getDowngradeLadder();
        const tier = thermal.getTier();
        if (ladder.length > 0 && tier >= ladder.length - 1) {
            return { text: '已到地板', side: 'idle' };
        }
        const window = Math.max(1, this._policy.windowSeconds);
        const elapsed = Math.max(0, now - this._lastDecisionAt);
        const remain = Math.ceil(window - (elapsed % window));
        if (this._isOverBudget()) {
            return { text: `采样中 · 仍超预算 · 判定 ${remain}s`, side: 'down' };
        }
        return { text: `采样中 · 降档判定 ${remain}s`, side: 'idle' };
    }

    /**
     * 升档侧状态：关闭 / 退避 / 观察窗 / 静默 / 等待。探针从 DOWN 那一刻起算，
     * 本场景默认冷却 0，所以静默时长就是配置的探测间隔。
     */
    private _describeUpPhase(): { text: string; side: 'down' | 'up' | 'idle' } {
        const now = this._now;
        const left = (until: number): number => Math.max(1, Math.ceil(until - now));
        if (!this._policy.enableAutoUpgrade) {
            return { text: '自动升档关闭', side: 'idle' };
        }
        if (now < this._backoffUntil) {
            return { text: `退避 ${left(this._backoffUntil)}s`, side: 'up' };
        }
        if (now < this._observeUntil) {
            return { text: `观察窗 ${left(this._observeUntil)}s`, side: 'up' };
        }
        const probeInterval = this._policy.probeIntervalSeconds;
        // 引擎的探针排期会被"超预算的每一拍"重置；地板处降不动时也一样。用
        // max(最后一次真实降档, 最后一次超预算) 才能贴近引擎的真实排期。
        const probeAt = Math.max(this._lastDownAt, this._lastOverBudgetAt) + probeInterval;
        const hasDown = this._lastDownAt > -1e8;
        const ladder = thermal.getDowngradeLadder();
        const tier = thermal.getTier();
        // 已经回到 base（档 0）就没有"下一次试探"了；否则探针时间早过，
        // 这里会一直落到最后的"等待试探（≤1s）"。
        if (tier <= 0) {
            return { text: '已在最高档', side: 'idle' };
        }
        if (!hasDown) {
            return { text: '待降档后启动', side: 'idle' };
        }
        const atFloor = ladder.length > 0 && tier >= ladder.length - 1;
        if (this._isOverBudget()) {
            // 仍超预算时引擎一直在走降档判定（地板处 stepDown 返回 false），探针不会被调度。
            return atFloor
                ? { text: '暂不试探（仍超预算）', side: 'down' }
                : { text: '等待负载回落', side: 'idle' };
        }
        if (now < probeAt) {
            return { text: `静默 ${left(probeAt)}s（共 ${probeInterval}s）`, side: 'up' };
        }
        return { text: '等待试探（≤1s）', side: 'up' };
    }

    /** 当前 EMA 帧时间是否超过触发线（与"帧时间"行变红同一判据）。 */
    private _isOverBudget(): boolean {
        const target = Number(game.frameRate) || 60;
        const budget = 1000 / Math.max(1, target);
        return this._emaMs > 0 && this._emaMs > budget * (1 + this._policy.triggerPercent / 100);
    }

    private _setField(key: string, text: string, warn = false, color?: Color): void {
        const label = this._statusValues[key];
        if (!label) {
            return;
        }
        label.string = text;
        label.color = color ?? (warn ? LAYOUT.status.warnColor : LAYOUT.status.textColor);
    }

    private _log(message: string): void {
        console.log(`[thermal-auto] ${message}`);
        this._logs.unshift(message);
        if (this._logs.length > LAYOUT.status.logLines) {
            this._logs.length = LAYOUT.status.logLines;
        }
        for (let i = 0; i < this._logLines.length; i++) {
            this._logLines[i].string = this._logs[i] ? `${i + 1}. ${this._logs[i]}` : `${i + 1}. -`;
        }
    }

    // ----------------------------------------------------------------
    // 通用 UI 工具
    // ----------------------------------------------------------------

    private _createPanel(name: string, width: number, height: number, background: Color, radius: number): Node {
        const panel = this._createUINode(name, width, height, this.node);
        const graphics = panel.addComponent(Graphics);
        const transform = panel.getComponent(UITransform);
        if (transform) {
            this._drawPanel(panel, transform, background, radius);
        }
        panel.on(Node.EventType.SIZE_CHANGED, (): void => {
            const current = panel.getComponent(UITransform);
            if (current) {
                this._drawPanel(panel, current, background, radius);
            }
        }, this);
        return panel;
    }

    private _drawPanel(panel: Node, transform: UITransform, background: Color, radius: number): void {
        const graphics = panel.getComponent(Graphics);
        if (!graphics) {
            return;
        }
        graphics.clear();
        graphics.fillColor = background;
        graphics.roundRect(-transform.width / 2, -transform.height / 2, transform.width, transform.height, radius);
        graphics.fill();
    }

    private _makeButton(parent: Node, text: string, onClick: () => void, width: number, height: number = LAYOUT.bottom.height): Node {
        const B = LAYOUT.bottom;
        const button = this._createUINode('Button', width, height, parent);
        const graphics = button.addComponent(Graphics);
        graphics.fillColor = B.buttonColor;
        graphics.roundRect(-width / 2, -height / 2, width, height, B.radius);
        graphics.fill();
        const label = this._addLabel(button, text, 0, 0, B.fontSize, B.buttonTextColor, width - 12, HorizontalTextAlignment.CENTER, 0.5);
        button.on(Node.EventType.TOUCH_END, onClick, this);
        return button;
    }

    private _createUINode(name: string, width: number, height: number, parent: Node): Node {
        const node = new Node(name);
        node.layer = Layers.Enum.UI_2D;
        const transform = node.addComponent(UITransform);
        transform.setContentSize(width, height);
        transform.setAnchorPoint(0.5, 0.5);
        parent.addChild(node);
        return node;
    }

    private _addWidget(node: Node, align: { top?: number; right?: number; bottom?: number; left?: number }): Widget {
        const widget = node.addComponent(Widget);
        if (align.top !== undefined) {
            widget.isAlignTop = true;
            widget.top = align.top;
        }
        if (align.right !== undefined) {
            widget.isAlignRight = true;
            widget.right = align.right;
        }
        if (align.bottom !== undefined) {
            widget.isAlignBottom = true;
            widget.bottom = align.bottom;
        }
        if (align.left !== undefined) {
            widget.isAlignLeft = true;
            widget.left = align.left;
        }
        widget.updateAlignment();
        return widget;
    }

    private _addLabel(
        parent: Node,
        text: string,
        x: number,
        y: number,
        size: number,
        color: Color,
        width: number,
        align: HorizontalTextAlignment = HorizontalTextAlignment.LEFT,
        anchorX = 0,
    ): Label {
        const node = new Node('Label');
        node.layer = Layers.Enum.UI_2D;
        const transform = node.addComponent(UITransform);
        transform.setContentSize(width, size + 6);
        transform.setAnchorPoint(anchorX, 0.5);
        node.setPosition(x, y, 0);
        parent.addChild(node);

        const label = node.addComponent(Label);
        label.string = text;
        label.fontSize = size;
        label.lineHeight = Math.round(size * 1.25);
        label.color = color;
        label.horizontalAlign = align;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        label.overflow = Label.Overflow.CLAMP;
        label.enableWrapText = false;
        return label;
    }
}
