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
    resources,
    screen,
    thermal,
    UITransform,
    utils,
    view,
    Widget,
} from 'cc';
import type { ThermalActionEvent, ThermalTier } from 'cc';

const { ccclass } = _decorator;

/** 允许的最低渲染缩放 */
const MIN_SCALE = 0.3;
/** 面板每 5 帧刷新一次，避免每帧改 Label 的开销。 */
const REFRESH_FRAMES = 5;
/** 实时 fps / 平均帧时间的 EMA 系数。 */
const EMA_ALPHA = 0.1;

/**
 * 所有"人需要调"的尺寸 / 位置 / 字号 / 负载参数都集中在这里。
 * 改完保存即可在 Creator 预览里看到效果，创建代码里不再出现魔法数字。
 */
const LAYOUT = {
    /**
     * 设计参考尺寸 —— 只作说明，**不参与任何坐标计算**。
     * 实际布局全部由 Widget 贴 Canvas 边缘完成，竖屏 / 横屏都跟着画布走。
     */
    design: { width: 960, height: 640 },

    /** 左上角状态面板（Widget: TOP | LEFT，宽高固定，高度按内容算） */
    status: {
        width: 430,
        margin: 24,
        topMargin: 60,
        padding: 14,
        titleSize: 28,
        titleGap: 8,
        lineHeight: 30,
        fontSize: 22,
        /** 两列布局：每列标签宽 98、值宽 97（402 = 2 x 195 + 12 列间距） */
        labelWidth: 98,
        columnGap: 12,
        /** 回调日志行数（3~5 行） */
        logLines: 3,
        sectionGap: 10,
        radius: 10,
        background: new Color(0, 0, 0, 150),
        textColor: new Color(235, 240, 245, 255),
        dimColor: new Color(150, 160, 170, 255),
        /** 声明值 vs 实际值不一致时的醒目色 */
        warnColor: new Color(255, 110, 90, 255),
    },

    /** 底部操作条（Widget: BOTTOM | LEFT | RIGHT；高度按内容自适应） */
    bottom: {
        margin: 24,
        padding: 14,
        captionHeight: 24,
        rowGap: 10,
        buttonHeight: 68,
        buttonGap: 10,
        fontSize: 24,
        radius: 8,
        background: new Color(0, 0, 0, 150),
        buttonColor: new Color(52, 78, 104, 235),
        buttonTextColor: new Color(240, 245, 250, 255),
        captionColor: new Color(190, 205, 220, 255),
    },

    /** 套餐行按 4 等分撑满底栏；其它行按钮宽度 */
    otherButtonWidth: 150,

    /** 按钮行数：套餐行 + 其它行（restore 已合并到 disable；手动 cubes 行已移除） */
    rowCount: 2,

    /** 3D 背景：关天空盒 + 深灰清屏色，让立方体和分辨率变化看得清 */
    camera: {
        clearColor: new Color(40, 44, 52, 255),
    },

    /** 立方体负载（阶段 1 只在 onLoad 里用一次） */
    cube: {
        count: 1000,
        /** 网格边长：side^3 = 立方体数量（side = 10 → 1000） */
        side: 10,
        /** 相邻立方体的中心间距 */
        spacing: 0.7,
        /** 单个立方体的边长 */
        size: 0.55,
        /** 每秒自转角度（度） */
        spinSpeed: 36,
        /**
         * 10 个高对比色（避开接近天空的浅蓝，否则在深灰背景上会糊在一起）。
         * spawnCubes 按网格坐标取色，保证相邻立方体颜色不同。
         */
        palette: [
            new Color(235, 64, 52, 255),   // 红
            new Color(245, 140, 32, 255),  // 橙
            new Color(250, 214, 48, 255),  // 黄
            new Color(120, 210, 60, 255),  // 黄绿
            new Color(32, 190, 120, 255),  // 绿
            new Color(20, 190, 200, 255),  // 青
            new Color(150, 80, 235, 255),  // 紫
            new Color(235, 70, 170, 255),  // 品红
            new Color(245, 245, 245, 255), // 白
            new Color(110, 120, 140, 255), // 灰蓝（深）
        ],
    },
};

/**
 * 4 个预设套餐：索引与 setTier 的档位一一对应（0 = base）。
 * 必须与 setDowngradeLadder 的字段严格一致，面板的"声明值"也从这里取。
 */
const TIERS: Array<{ name: string; cubes: number; scale: number; fps: number }> = [
    { name: '全开', cubes: 1000, scale: 1.0, fps: 60 },
    { name: '省显存', cubes: 1000, scale: 0.3, fps: 60 },
    { name: '减负载', cubes: 500, scale: 0.3, fps: 60 },
    { name: '极省', cubes: 500, scale: 0.3, fps: 30 },
];

/** 套餐按钮的序号前缀（视觉上区分 ①②③④） */
const TIER_MARKS = ['①', '②', '③', '④'];

/** 状态面板的字段列表。 */
const STATUS_FIELDS: Array<{ key: string; label: string }> = [
    { key: 'tier', label: 'tier' },
    { key: 'cubes', label: 'cubes' },
    { key: 'scale', label: 'scale' },
    { key: 'fsr', label: 'FSR' },
    { key: 'owner', label: '引擎写入' },
    { key: 'fps', label: 'target fps' },
    { key: 'realFps', label: 'real fps' },
    { key: 'avgFrame', label: 'avg frame' },
    { key: 'minScale', label: 'minScale' },
];

const PLACEHOLDER = '-';
const ENGINE_OWNER = 'engine';

interface ManualUi {
    status: Node;
    bottom: Node;
    tierRow: Node;
    otherRow: Node;
    statusValues: Record<string, Label>;
    logLines: Label[];
}

/**
 * 手动温控（一键挡位）用例。
 *
 * 4 个挡位分别改变「立方体数量（业务）+ 渲染分辨率（引擎）+ 帧率（引擎）」：
 *  - ① 全开 1000 / 1.00 / 60  ② 省显存 1000 / 0.30 / 60
 *  - ③ 减负载 500 / 0.30 / 60  ④ 极省 500 / 0.30 / 30
 *
 * 接线约定：
 *  - enable 只在启动时调一次，按钮里绝不重复传 config；
 *  - setTier 帧末生效，面板每 5 帧刷新一次，所以按钮回调里不立即读 getTier 判断成功；
 *  - 实时 fps 自己用 dt 做 EMA。
 */
@ccclass('ThermalManual')
export class ThermalManual extends Component {
    private _ui!: ManualUi;
    private _statusValues: Record<string, Label> = {};
    private _logLines: Label[] = [];
    private _cubeRoot: Node | null = null;
    private _cubeNodes: Node[] = [];
    private _mesh: Mesh | null = null;
    private _materials: Material[] = [];
    private _mainCamera: Camera | null = null;
    private _spin = 0;

    private _barWidth = 0;
    private _caption: Label | null = null;
    private _rows: Array<{ node: Node; contentWidth: number }> = [];
    private _titleLabel: Label | null = null;
    private _enableButtonLabel: Label | null = null;
    private _thermalAvailable = false;
    private _cubes = 0;

    /** 实时帧时间 EMA（毫秒）与实时 fps（由它反推） */
    private _emaMs = 0;
    private _emaFps = 0;
    private _frame = 0;
    private _logs: string[] = [];

    onLoad(): void {
        this._thermalAvailable = this._detectThermal();

        const status = this.buildStatusPanel();
        const bottom = this.buildBottomBar();
        this._ui = {
            status,
            bottom,
            tierRow: this.buildTierRow(bottom),
            otherRow: this.buildOtherRow(bottom),
            statusValues: this._statusValues,
            logLines: this._logLines,
        };
        bottom.on(Node.EventType.SIZE_CHANGED, this._onBarResized, this);
        this._setupBackground();
        this._setupThermal();
        this.spawnCubes(TIERS[0].cubes);
        this._refreshPanel();
    }

    start(): void {
        this._fitMainCamera();
        view.on('canvas-resize', this._onCanvasResize, this);
    }

    onDestroy(): void {
        view.off('canvas-resize', this._onCanvasResize, this);
    }

    update(dt: number): void {
        this._spin = (this._spin + dt * LAYOUT.cube.spinSpeed) % 360;
        for (let i = 0; i < this._cubeNodes.length; i++) {
            const node = this._cubeNodes[i];
            node.setRotationFromEuler(this._spin + i * 0.7, this._spin * 0.8 + i, 0);
        }
        if (dt > 0) {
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

    // ----------------------------------------------------------------
    // 温控接线
    // ----------------------------------------------------------------

    private _detectThermal(): boolean {
        const api = thermal as unknown as { enable?: unknown } | null | undefined;
        return !!api && typeof api.enable === 'function';
    }

    private _setupThermal(): void {
        if (!this._thermalAvailable) {
            this._log('cc.thermal 不可用：未勾 thermal 或使用自带引擎，按钮不会生效');
            return;
        }

        thermal.onTierChange((index: number, tier: ThermalTier): void => {
            const name = TIERS[index] ? TIERS[index].name : '?';
            this._log(`tier → ${index} (${name})`);
            this._refreshPanel();
        });

        thermal.onAction((event: ThermalActionEvent): void => {
            const reason = event.reason ? ` (${event.reason})` : '';
            this._log(`${event.direction} ${event.lever} ${event.from} → ${event.to}${reason}`);
        });

        // 1、第一次 enable 必须带 minScale: 0.3，否则 0.3 档会停在 0.7 并打 unreachable 警告。
        thermal.enable({ minScale: MIN_SCALE, warmupSeconds: 0, enableFsr: true });

        // 2、阶梯字段走引擎，cubes 走 onApply；onApply 不继承，每档都写。
        const tiers: ThermalTier[] = [
            { scale: 0.30, onApply: () => this.applyCubes(1000) },
            { scale: 0.30, onApply: () => this.applyCubes(500) },
            { frameRate: 30, scale: 0.30, onApply: () => this.applyCubes(500) },
        ];
        thermal.setDowngradeLadder(tiers, {
            base: { frameRate: 60, scale: 1.0, onApply: () => this.applyCubes(1000) },
        });

        // 3、兜底应用一次 base，确保初始状态与档 0 一致。
        thermal.setTier(0);

        resources.load('thermal-manual/builtin-fsr', Material, (err, material): void => {
            if (err || !material) {
                console.error('[thermal-manual] resources.load(thermal-manual/builtin-fsr) failed:', err);
                this._log('FSR 材质加载失败：FSR 退化为普通降采样');
                return;
            }
            thermal.setFsrMaterial(material);
            this._log('FSR 材质已加载（builtin-fsr）');
        });

        this._log('thermal enabled：minScale=0.3 / warmup=0 / 4 档阶梯');
    }

    /** 档位按钮：setTier 帧末生效，这里只负责请求。 */
    private _selectTier(index: number): void {
        if (!this._requireThermal()) {
            return;
        }
        if (!thermal.setTier(index)) {
            this._log(`setTier(${index}) 被拒绝（未 enable 或自动模式）`);
        }
    }

    private _stepDown(): void {
        if (!this._requireThermal()) {
            return;
        }
        if (!thermal.stepDown()) {
            this._log('已到底（tier 3），无法继续降档');
        }
    }

    private _stepUp(): void {
        if (!this._requireThermal()) {
            return;
        }
        if (!thermal.stepUp()) {
            this._log('已在 base（tier 0），无法继续升档');
        }
    }

    private _toggleFsr(): void {
        if (!this._requireThermal()) {
            return;
        }
        const next = !thermal.isFsrEnabled();
        thermal.setFsrEnabled(next);
        const scale = thermal.getShadingScale();
        const note = scale >= 0.999 ? '（scale=1.00，无视觉变化属正常）' : '';
        this._log(`FSR ${next ? 'on' : 'off'}${note}`);
        this._refreshPanel();
    }

    /** enable/disable 合一：disable 会 restore 到 base；再次 enable 不重新应用 config（README 有说明）。 */
    private _toggleEnabled(): void {
        if (!this._requireThermal()) {
            return;
        }
        if (thermal.getState().enabled) {
            thermal.disable();
            this._log('disable → restore 到 base（档 0 / 1000 / 1.00 / 60）');
        } else {
            thermal.enable({ minScale: MIN_SCALE, warmupSeconds: 0, enableFsr: true });
            this._log('enable()：config 只在首次生效，引擎会打一条 config ignored 警告');
        }
        this._refreshPanel();
    }

    private _clampedTier(): number {
        const tier = this._thermalAvailable ? thermal.getTier() : 0;
        return Math.min(Math.max(tier, 0), TIERS.length - 1);
    }

    private _requireThermal(): boolean {
        if (!this._thermalAvailable) {
            this._log('thermal 不可用，操作被忽略');
            return false;
        }
        return true;
    }

    // ----------------------------------------------------------------
    // 面板刷新
    // ----------------------------------------------------------------

    private _refreshPanel(): void {
        const enabled = this._thermalAvailable && thermal.getState().enabled;
        const tier = this._clampedTier();
        const declared = TIERS[tier];
        const ladder = this._thermalAvailable ? thermal.getDowngradeLadder() : [];
        const maxTier = ladder.length > 0 ? ladder.length - 1 : TIERS.length - 1;

        if (this._titleLabel) {
            this._titleLabel.string = !this._thermalAvailable
                ? '手动温控 · thermal 不可用'
                : (enabled ? '手动温控 · 状态' : '手动温控 · 状态（已禁用）');
        }
        if (this._enableButtonLabel) {
            this._enableButtonLabel.string = enabled ? 'disable' : 'enable';
        }

        if (!enabled) {
            this._setField('tier', '—', false);
            this._setField('cubes', '—', false);
            this._setField('scale', '—', false);
            this._setField('fps', '—', false);
            this._setField('fsr', '—', false);
        } else {
            this._setField('tier', `${tier} / ${maxTier}`, false);
            const cubesMismatch = this._cubes !== declared.cubes;
            this._setField(
                'cubes',
                cubesMismatch ? `${this._cubes}≠${declared.cubes}` : `${this._cubes}`,
                cubesMismatch,
            );

            const scale = thermal.getShadingScale();
            const scaleMismatch = Math.abs(scale - declared.scale) > 0.005;
            this._setField(
                'scale',
                scaleMismatch ? `${scale.toFixed(2)}≠${declared.scale.toFixed(2)}` : scale.toFixed(2),
                scaleMismatch,
            );

            const fps = game.frameRate;
            const fpsMismatch = fps !== declared.fps;
            this._setField('fps', fpsMismatch ? `${fps}≠${declared.fps}` : `${fps}`, fpsMismatch);

            this._setField('fsr', thermal.isFsrEnabled() ? 'on' : 'off', false);
        }

        this._setField('realFps', this._emaFps > 0 ? this._emaFps.toFixed(1) : PLACEHOLDER, false);
        this._setField('avgFrame', this._emaMs > 0 ? `${this._emaMs.toFixed(2)} ms` : PLACEHOLDER, false);
        this._setField('minScale', MIN_SCALE.toFixed(2), false);
        this._setField('owner', ENGINE_OWNER, false);
    }

    private _setField(key: string, text: string, mismatch: boolean): void {
        const label = this._ui.statusValues[key];
        if (!label) {
            return;
        }
        label.string = text;
        label.color = mismatch ? LAYOUT.status.warnColor : LAYOUT.status.textColor;
    }

    /** 追加一条回调日志：控制台 + 面板最上面 3 行。 */
    private _log(message: string): void {
        console.log(`[thermal-manual] ${message}`);
        if (!this._ui) {
            return;
        }
        this._logs.unshift(message);
        if (this._logs.length > LAYOUT.status.logLines) {
            this._logs.length = LAYOUT.status.logLines;
        }
        for (let i = 0; i < this._ui.logLines.length; i++) {
            this._ui.logLines[i].string = this._logs[i] ? `${i + 1}. ${this._logs[i]}` : `${i + 1}. -`;
        }
    }

    // ----------------------------------------------------------------
    // UI 构建
    // ----------------------------------------------------------------

    /** 左上角状态面板：标题 + 两列字段 + 3 行回调日志；Widget 贴 TOP | LEFT（避开右上角胶囊）。 */
    private buildStatusPanel(): Node {
        const S = LAYOUT.status;
        const rows = Math.ceil(STATUS_FIELDS.length / 2);
        const height = S.padding * 2
            + S.titleSize + S.titleGap
            + rows * S.lineHeight
            + S.sectionGap
            + (1 + S.logLines) * S.lineHeight;
        const panel = this.createPanel('StatusPanel', S.width, height, S.background, S.radius);
        this.addWidget(panel, { top: S.topMargin, left: S.margin });

        const left = -S.width / 2 + S.padding;
        const contentWidth = S.width - S.padding * 2;
        const columnWidth = (contentWidth - S.columnGap) / 2;
        const valueWidth = columnWidth - S.labelWidth;
        const columnX = [left, left + columnWidth + S.columnGap];

        let cursor = height / 2 - S.padding;
        this._titleLabel = this.addLabel(panel, '手动温控 · 状态', left, cursor - S.titleSize / 2, S.titleSize, S.textColor, contentWidth);
        cursor -= S.titleSize + S.titleGap;

        for (let i = 0; i < rows; i++) {
            const y = cursor - S.lineHeight / 2;
            const leftField = STATUS_FIELDS[i];
            const rightField = STATUS_FIELDS[i + rows];
            if (leftField) {
                this.addLabel(panel, leftField.label, columnX[0], y, S.fontSize, S.dimColor, S.labelWidth);
                const value = this.addLabel(
                    panel, leftField.key === 'owner' ? ENGINE_OWNER : PLACEHOLDER,
                    columnX[0] + S.labelWidth, y, S.fontSize, S.textColor, valueWidth,
                );
                this._statusValues[leftField.key] = value;
            }
            if (rightField) {
                this.addLabel(panel, rightField.label, columnX[1], y, S.fontSize, S.dimColor, S.labelWidth);
                const value = this.addLabel(
                    panel, PLACEHOLDER,
                    columnX[1] + S.labelWidth, y, S.fontSize, S.textColor, valueWidth,
                );
                this._statusValues[rightField.key] = value;
            }
            cursor -= S.lineHeight;
        }

        cursor -= S.sectionGap;
        this.addLabel(panel, '── 回调日志 ──', left, cursor - S.lineHeight / 2, S.fontSize, S.dimColor, contentWidth);
        cursor -= S.lineHeight;
        for (let i = 0; i < S.logLines; i++) {
            const line = this.addLabel(
                panel, `${i + 1}. ${PLACEHOLDER}`, left, cursor - S.lineHeight / 2,
                S.fontSize, S.dimColor, contentWidth,
            );
            this._logLines.push(line);
            cursor -= S.lineHeight;
        }
        return panel;
    }

    private buildBottomBar(): Node {
        const B = LAYOUT.bottom;
        const height = this.bottomHeight();
        const parentWidth = this.parentWidth();
        const width = parentWidth > 0 ? Math.max(1, parentWidth - B.margin * 2) : B.padding * 2 + 1;
        const bar = this.createPanel('BottomBar', width, height, B.background, B.radius);
        this.addWidget(bar, { bottom: B.margin, left: B.margin, right: B.margin });

        const barWidth = bar.getComponent(UITransform)?.width ?? width;
        this._barWidth = barWidth;
        this._caption = this.addLabel(
            bar,
            '手动温控 · 一键套餐（点按钮后看左上角：声明值 vs 实际值）',
            -barWidth / 2 + B.padding,
            height / 2 - B.padding - B.captionHeight / 2,
            B.fontSize, B.captionColor, Math.max(1, barWidth - B.padding * 2),
        );
        return bar;
    }

    /** 套餐行：按钮按 4 等分撑满底栏，文案两行（名称 + 参数）。 */
    private buildTierRow(parent: Node): Node {
        const B = LAYOUT.bottom;
        const available = Math.max(1, this._barWidth - B.padding * 2);
        const w = Math.max(1, Math.floor((available - (TIERS.length - 1) * B.buttonGap) / TIERS.length));
        const total = TIERS.length * w + (TIERS.length - 1) * B.buttonGap;
        const row = this.createRow('TierRow', parent, this.rowY(0), total);
        let x = -total / 2 + w / 2;
        for (let i = 0; i < TIERS.length; i++) {
            const tier = TIERS[i];
            const text = `${TIER_MARKS[i]} ${tier.name}\n${tier.cubes}/${tier.scale.toFixed(2)}/${tier.fps}`;
            const button = this.makeButton(row, text, () => this._selectTier(i), w);
            const label = this._findButtonLabel(button);
            if (label) {
                label.lineHeight = 26;
                const labelTransform = label.node.getComponent(UITransform);
                if (labelTransform) {
                    labelTransform.setContentSize(w - 12, 56);
                }
            }
            button.setPosition(x, 0, 0);
            x += w + B.buttonGap;
        }
        return row;
    }

    private buildOtherRow(parent: Node): Node {
        const B = LAYOUT.bottom;
        const w = LAYOUT.otherButtonWidth;
        const actions: Array<{ text: string; onClick: () => void }> = [
            { text: '↓ 降一档', onClick: (): void => this._stepDown() },
            { text: '↑ 升一档', onClick: (): void => this._stepUp() },
            { text: 'FSR on/off', onClick: (): void => this._toggleFsr() },
            { text: 'enable', onClick: (): void => this._toggleEnabled() },
        ];
        const total = actions.length * w + (actions.length - 1) * B.buttonGap;
        const row = this.createRow('OtherRow', parent, this.rowY(1), total);
        let x = -total / 2 + w / 2;
        for (const action of actions) {
            const button = this.makeButton(row, action.text, action.onClick, w);
            button.setPosition(x, 0, 0);
            if (action.text === 'enable') {
                this._enableButtonLabel = this._findButtonLabel(button);
            }
            x += w + B.buttonGap;
        }
        return row;
    }

    /** 按钮工厂创建的 Label 子节点（enable/disable 文字需要动态改）。 */
    private _findButtonLabel(button: Node): Label | null {
        const node = button.getChildByName('Label');
        return node ? node.getComponent(Label) : null;
    }

    /** 底栏高度 = 上下 padding + 标题行 + 按钮行 + 行间距（不再依赖固定 height）。 */
    private bottomHeight(): number {
        const B = LAYOUT.bottom;
        const rows = LAYOUT.rowCount;
        return B.padding * 2
            + B.captionHeight
            + B.rowGap
            + rows * B.buttonHeight
            + (rows - 1) * B.rowGap;
    }

    /** 第 rowIndex 排按钮在底栏坐标系里的 y（0 = 套餐行）。 */
    private rowY(rowIndex: number): number {
        const B = LAYOUT.bottom;
        const top = this.bottomHeight() / 2 - B.padding - B.captionHeight - B.rowGap;
        return top - B.buttonHeight / 2 - rowIndex * (B.buttonHeight + B.rowGap);
    }

    /** 窗口尺寸变化：底栏被 Widget 拉伸/压缩后，重绘底板并按新宽度重排标题与三行。 */
    private _onBarResized(): void {
        if (!this._ui) {
            return;
        }
        const transform = this._ui.bottom.getComponent(UITransform);
        if (!transform) {
            return;
        }
        this._barWidth = transform.width;
        this._drawPanel(this._ui.bottom, transform, LAYOUT.bottom.background, LAYOUT.bottom.radius);
        if (this._caption) {
            this._caption.node.setPosition(-this._barWidth / 2 + LAYOUT.bottom.padding, this._caption.node.position.y, 0);
            const captionTransform = this._caption.node.getComponent(UITransform);
            if (captionTransform) {
                captionTransform.setContentSize(Math.max(1, this._barWidth - LAYOUT.bottom.padding * 2), captionTransform.height);
            }
        }
        for (const row of this._rows) {
            this._fitRow(row.node, row.contentWidth);
        }
    }

    /** 一行内容比底栏还宽时，整行等比缩小（间距参数不变，相对布局不变）。 */
    private _fitRow(row: Node, contentWidth: number): void {
        const available = this._barWidth - LAYOUT.bottom.padding * 2;
        const fit = available > 0 && contentWidth > available ? available / contentWidth : 1;
        row.setScale(fit, fit, 1);
    }

    /** 按钮工厂：圆角底 + 居中文字 + TOUCH_END。 */
    private makeButton(parent: Node, text: string, onClick: () => void, width: number = LAYOUT.otherButtonWidth): Node {
        const B = LAYOUT.bottom;
        const button = new Node('Button');
        button.layer = Layers.Enum.UI_2D;
        const transform = button.addComponent(UITransform);
        transform.setContentSize(width, B.buttonHeight);
        transform.setAnchorPoint(0.5, 0.5);
        parent.addChild(button);

        const graphics = button.addComponent(Graphics);
        graphics.fillColor = B.buttonColor;
        graphics.roundRect(-width / 2, -B.buttonHeight / 2, width, B.buttonHeight, B.radius);
        graphics.fill();

        this.addLabel(
            button, text, 0, 0, B.fontSize, B.buttonTextColor,
            width - 12, HorizontalTextAlignment.CENTER, 0.5,
        );
        button.on(Node.EventType.TOUCH_END, onClick, this);
        return button;
    }

    /** 面板 / 底栏：[锚点 0.5,0.5] 的半透明圆角矩形；尺寸变化时自动重绘。 */
    private createPanel(name: string, width: number, height: number, background: Color, radius: number): Node {
        const panel = this.createUINode(name, width, height, this.node);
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

    /** 一排按钮的容器：等宽行，按钮在行内从左到右居中排。 */
    private createRow(name: string, parent: Node, y: number, width: number): Node {
        const row = this.createUINode(name, width, LAYOUT.bottom.buttonHeight, parent);
        row.setPosition(0, y, 0);
        this._rows.push({ node: row, contentWidth: width });
        this._fitRow(row, width);
        return row;
    }

    /** 创建 UI 节点并统一设置 UI_2D 层与尺寸（UI 相机只渲染 UI_2D 层）。 */
    private createUINode(name: string, width: number, height: number, parent: Node): Node {
        const node = new Node(name);
        node.layer = Layers.Enum.UI_2D;
        const transform = node.addComponent(UITransform);
        transform.setContentSize(width, height);
        transform.setAnchorPoint(0.5, 0.5);
        parent.addChild(node);
        return node;
    }

    /** 给节点挂 Widget 并按传入的边对齐；立即 updateAlignment，保证后续能读到真实宽高。 */
    private addWidget(node: Node, align: { top?: number; right?: number; bottom?: number; left?: number }): Widget {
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

    /** 自己所在节点（Canvas）的宽；用于给底栏一个初始宽度，拿不到时按 0 处理。 */
    private parentWidth(): number {
        const transform = this.node.getComponent(UITransform);
        return transform && transform.width > 0 ? transform.width : 0;
    }

    /** 文本节点：anchorX = 0 时左对齐（字段名 / 值），0.5 时用于按钮居中。 */
    private addLabel(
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
        return label;
    }

    // ----------------------------------------------------------------
    // 3D 背景：立方体负载
    // ----------------------------------------------------------------

    /** 场景背景：关天空盒 + 主相机深灰清屏；同时缓存主相机供自适应使用。 */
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
            console.error('[thermal-manual] main 3D camera not found; background and camera fit are skipped');
            return;
        }
        this._mainCamera = mainCamera;
        // clearFlags 保持 SOLID_COLOR | DEPTH | STENCIL，只改颜色。
        mainCamera.clearColor = LAYOUT.camera.clearColor;
    }

    /** 画布尺寸变化（含横竖屏切换）时重新算相机距离。 */
    private _onCanvasResize(): void {
        this._fitMainCamera();
    }

    /**
     * 按当前屏幕宽高比把主相机放到能看全网格的距离：
     * dist = max(halfExtent / halfH, halfExtent / halfV) + halfExtent + 2
     */
    private _fitMainCamera(): void {
        const camera = this._mainCamera;
        if (!camera) {
            return;
        }
        const C = LAYOUT.cube;
        const halfExtent = (C.side - 1) / 2 * C.spacing;
        const halfV = Math.tan(camera.fov * Math.PI / 180 / 2);
        const halfH = halfV * this._screenAspect();
        if (!(halfV > 0) || !(halfH > 0)) {
            return;
        }
        const dist = Math.max(halfExtent / halfH, halfExtent / halfV) + halfExtent + 2;
        camera.node.setPosition(0, 0, dist);
    }

    /** 真实屏幕宽高比（screen.windowSize），拿不到时退回 view 的可见尺寸。 */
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

    /**
     * 取立方体材质（每个 palette 颜色一份）。不能 `new Material().initialize({ effectName: 'builtin-standard' })`：
     * 微信小游戏包里 builtin-standard 没有被任何资源引用时会被裁掉，initialize 得到的材质
     * passes 为空，MeshRenderer.onLoad 就会在 localSetLayout 上崩。
     * 这里改为拷贝引擎自带的 `missing-material`（它引用的 effect 在内部包里，不会被裁），
     * 并断言拷出来的材质确实有 pass。
     */
    private _ensureCubeMaterials(): Material[] {
        if (this._materials.length > 0) {
            return this._materials;
        }
        const base = builtinResMgr.get<Material>('missing-material') as Material | null;
        if (!base) {
            console.error('[thermal-manual] builtin material "missing-material" is unavailable; cubes are skipped');
            return [];
        }
        const materials: Material[] = [];
        for (const color of LAYOUT.cube.palette) {
            const material = new Material();
            material.copy(base);
            material.setProperty('mainColor', color);
            if (!material.passes || material.passes.length === 0) {
                console.error(`[thermal-manual] cube material rgb(${color.r},${color.g},${color.b}) has no passes; cubes are skipped`);
                return [];
            }
            materials.push(material);
        }
        this._materials = materials;
        return materials;
    }

    /** 生成（或补足到）count 个立方体。 */
    private spawnCubes(count: number): void {
        const materials = this._ensureCubeMaterials();
        if (materials.length === 0) {
            return;
        }
        // 生成第一个立方体之前断言材质可用：没有 pass 的材质会让 MeshRenderer 在 onLoad 崩。
        if (this._cubeNodes.length === 0 && !materials[0].passes.length) {
            console.error('[thermal-manual] cube material has zero passes; cubes are skipped');
            return;
        }

        const size = LAYOUT.cube.size;
        if (!this._mesh) {
            this._mesh = utils.createMesh(primitives.box({ width: size, height: size, length: size }));
        }
        if (!this._cubeRoot) {
            const scene = this.node.scene;
            const root = new Node('CubeGrid');
            root.layer = Layers.Enum.DEFAULT;
            scene?.addChild(root);
            this._cubeRoot = root;
        }

        const mesh = this._mesh;
        const root = this._cubeRoot;
        if (!mesh || !root) {
            return;
        }
        const side = LAYOUT.cube.side;
        const spacing = LAYOUT.cube.spacing;
        const half = (side - 1) / 2;
        for (let i = this._cubeNodes.length; i < count; i++) {
            const gx = i % side;
            const gy = Math.floor(i / side) % side;
            const gz = Math.floor(i / (side * side)) % side;
            const node = new Node(`Cube${i}`);
            node.layer = Layers.Enum.DEFAULT;
            node.setPosition((gx - half) * spacing, (gy - half) * spacing, (gz - half) * spacing);

            const renderer = node.addComponent(MeshRenderer);
            renderer.mesh = mesh;
            // 按网格坐标取色：相邻格子的 (3,5,7) 权重和必然不同；不用 i % 10，减数量时不会整片跳色。
            renderer.setMaterial(materials[(gx * 3 + gy * 5 + gz * 7) % materials.length], 0);

            root.addChild(node);
            this._cubeNodes.push(node);
        }
        this._cubes = this._cubeNodes.length;
    }

    /** 业务侧调整立方体数量（档位 onApply、手动 ±100 都走这里）。 */
    public applyCubes(count: number): void {
        this.setCubeCount(count);
    }

    /** 调整立方体数量（只动业务负载，不动引擎）。 */
    public setCubeCount(count: number): void {
        const target = Math.max(0, Math.floor(count));
        if (target > this._cubeNodes.length) {
            this.spawnCubes(target);
            this._cubes = this._cubeNodes.length;
            return;
        }
        for (let i = this._cubeNodes.length - 1; i >= target; i--) {
            this._cubeNodes[i].destroy();
        }
        this._cubeNodes.length = target;
        this._cubes = this._cubeNodes.length;
    }
}
