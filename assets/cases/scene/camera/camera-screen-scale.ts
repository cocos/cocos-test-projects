import { _decorator, Camera, Color, Component, director, EventKeyboard, Graphics, input, Input, js, KeyCode, Label, Layers, Node, profiler, Rect, settings, UITransform } from 'cc';
import { NATIVE } from 'cc/env';

const { ccclass, property } = _decorator;
const steps = [
    { name: '纯 UI', game: 0.5, hud: 1, hint: '左侧细线变软，右侧保持清晰' },
    { name: '原图对照', game: 1, hud: 1, hint: '两侧文字与细线应同样清晰' },
    { name: '运行时切换', game: 0.75, hud: 1, hint: '左侧清晰度介于第 1 和 2 项之间' },
    { name: '叠加保护', game: 0.5, hud: 0.5, mixed: true, hint: 'HUD 请求半分辨率，仍应清晰' },
    { name: '独立分屏', game: 0.5, hud: 0.75, split: true, hint: '左右独立缩放，交界处无缝隙' },
    { name: '全局优先', game: 0.5, hud: 1, split: true, runtime: 0.75, hint: '全局 0.75 覆盖两侧相机设置' },
];

// The built-in pipeline scripts are optional in a legacy build.
type BuiltinSettings = Component & { shadingScaleEnable: boolean; shadingScale: number };

@ccclass('CameraScreenScale')
export class CameraScreenScale extends Component {
    @property(Camera)
    gameCamera!: Camera;

    @property(Camera)
    hudCamera!: Camera;

    private index = 0;
    private previousScale?: number;
    private restoreStats = false;
    private gameSettings?: BuiltinSettings;
    private hudSettings?: BuiltinSettings;
    private gamePanel!: Node;
    private hudPanel!: Node;
    private gameTitle!: Label;
    private hudTitle!: Label;
    private hint!: Label;
    private step!: Label;

    start () {
        this.restoreStats = profiler.isShowingStats();
        if (this.restoreStats) profiler.hideStats();
        const root = director.root!;
        const builtin = NATIVE ? settings.querySettings('rendering', 'customPipeline') : root.usesCustomPipeline;
        this.gamePanel = this.panel(this.node, '游戏画面', new Color(95, 218, 255));
        this.hudPanel = this.panel(this.hudCamera.node.parent!, '独立 HUD', new Color(76, 230, 184));
        this.gameTitle = this.text(this.gamePanel, 105, 26);
        this.hudTitle = this.text(this.hudPanel, 105, 26);
        this.step = this.text(this.gamePanel, -111, 24);
        this.hint = this.text(this.gamePanel, -165, 19);
        this.text(this.hudPanel, -111, 20).string = builtin ? '新管线 · Shading Scale' : '旧管线 · Screen Scale';
        this.button(-93, '上一项', -1);
        this.button(93, '下一项', 1);
        this.layout();
        if (builtin) {
            if (!js.getClassByName('BuiltinPipelineSettings')) {
                this.step.string = '请启用新管线内置脚本';
                return;
            }
            this.gameSettings = this.gameCamera.addComponent('BuiltinPipelineSettings') as BuiltinSettings;
            this.hudSettings = this.hudCamera.addComponent('BuiltinPipelineSettings') as BuiltinSettings;
        }
        this.previousScale = root.pipeline.shadingScale;
        this.show(0, true);
        input.on(Input.EventType.KEY_DOWN, this.onKey, this);
        this.node.on(Node.EventType.SIZE_CHANGED, this.layout, this);
    }

    public show (index: number, initial = false) {
        if (this.previousScale === undefined) return;
        this.index = (index + steps.length) % steps.length;
        const test = steps[this.index];
        const { split, runtime = 1 } = test;
        const { gameCamera, hudCamera } = this;
        director.root!.pipeline.shadingScale = runtime;
        gameCamera.visibility = this.node.layer | (test.mixed ? Layers.Enum.DEFAULT : 0);
        hudCamera.visibility = this.hudPanel.layer | (runtime !== 1 ? Layers.Enum.DEFAULT : 0);
        hudCamera.clearFlags = split ? Camera.ClearFlag.SOLID_COLOR : Camera.ClearFlag.DEPTH_ONLY;
        gameCamera.rect = new Rect(0, 0, split ? 0.5 : 1, 1);
        hudCamera.rect = split ? new Rect(0.5, 0, 0.5, 1) : new Rect(0, 0, 1, 1);
        if (this.gameSettings && this.hudSettings) {
            this.gameSettings.shadingScaleEnable = test.game !== 1;
            this.gameSettings.shadingScale = test.game;
            // On Builtin, UI only follows the global scale when the camera opts in.
            this.hudSettings.shadingScaleEnable = test.hud !== 1 || runtime !== 1;
            this.hudSettings.shadingScale = test.hud;
        } else {
            // Leave the serialized 0.5 untouched on first launch.
            if (!initial) gameCamera.screenScale = test.game;
            hudCamera.screenScale = test.hud;
        }
        this.gameTitle.string = '预期 × ' + (runtime === 1 ? test.game : runtime);
        this.hudTitle.string = '预期 × ' + (split ? test.runtime ?? test.hud : 1);
        this.step.string = (this.index + 1) + ' / ' + steps.length + '    ' + test.name;
        this.hint.string = test.hint;
        this.layout();
    }

    private layout () {
        const { width, height } = this.node.getComponent(UITransform)!;
        const split = steps[this.index].split;
        const scale = Math.min(width / 920, height / 510);
        this.gamePanel.setScale(scale, scale, 1);
        this.hudPanel.setScale(scale, scale, 1);
        this.gamePanel.setPosition(split ? 0 : -220 * scale, 0, 0);
        this.hudPanel.setPosition(split ? 0 : 220 * scale, 0, 0);
    }

    private child (parent: Node, name: string) {
        const node = new Node(name);
        node.layer = parent.layer;
        node.parent = parent;
        node.addComponent(UITransform);
        return node;
    }

    private text (parent: Node, y: number, size: number) {
        const node = this.child(parent, 'Text');
        node.setPosition(0, y, 0);
        const label = node.addComponent(Label);
        label.fontSize = size;
        label.lineHeight = size + 6;
        label.color = new Color(235, 243, 255);
        return label;
    }

    private panel (canvas: Node, title: string, accent: Color) {
        const panel = this.child(canvas, title);
        const g = panel.addComponent(Graphics);
        g.fillColor = new Color(27, 43, 68);
        g.roundRect(-208, -212, 416, 424, 18);
        g.fill();
        const heading = this.text(panel, 158, 32);
        heading.string = title;
        heading.color = accent;
        this.text(panel, 41, 23).string = '生命值  100 / 100    Aa 012345';
        this.text(panel, 4, 17).string = '生命值  100 / 100    Aa 012345';
        // Identical line pairs on both cameras reveal filtering at different scales.
        g.fillColor = Color.WHITE;
        for (let group = 0; group < 3; ++group) {
            const w = 1 << group;
            for (let x = 0; x < 96; x += w * 2) g.rect(-168 + group * 120 + x, -78, w, 48);
        }
        g.fill();
        return panel;
    }

    private button (x: number, title: string, delta: number) {
        const node = this.child(this.hudPanel, title);
        node.setPosition(x, -165, 0);
        node.getComponent(UITransform)!.setContentSize(168, 58);
        const g = node.addComponent(Graphics);
        g.fillColor = new Color(38, 100, 135);
        g.roundRect(-84, -29, 168, 58, 10);
        g.fill();
        this.text(node, 0, 23).string = title;
        node.on(Node.EventType.TOUCH_END, () => this.show(this.index + delta));
    }

    private onKey (event: EventKeyboard) {
        if (event.keyCode === KeyCode.SPACE) this.show(this.index + 1);
    }

    onDestroy () {
        if (this.restoreStats) profiler.showStats();
        input.off(Input.EventType.KEY_DOWN, this.onKey, this);
        this.node.off(Node.EventType.SIZE_CHANGED, this.layout, this);
        if (this.previousScale !== undefined && director.root?.pipeline) {
            director.root.pipeline.shadingScale = this.previousScale;
        }
    }
}
