import * as cc from 'cc';
import { _decorator, Button, Canvas, Component, EventTouch, Label, Node, PageView, Slider, Toggle, UITransform, Vec2 } from 'cc';

const { ccclass, property } = _decorator;
// Defer the feature requirement until this scene is actually opened.
const CanvasSpace = Reflect.get(cc, 'CanvasSpace') as typeof cc.CanvasSpace;

@ccclass('WorldControlsQA')
export class WorldControlsQA extends Component {
    @property(Canvas) panel: Canvas = null!;
    @property(Button) space: Button = null!;
    @property(Label) spaceText: Label = null!;
    @property(Button) tilt: Button = null!;
    @property(Node) pause: Node = null!;
    @property(Slider) slider: Slider = null!;
    @property(Label) amount: Label = null!;
    @property(Toggle) toggle: Toggle = null!;
    @property(PageView) pages: PageView = null!;
    @property([Button]) items: Button[] = [];
    @property(Node) pad: Node = null!;
    @property(Node) cursor: Node = null!;
    @property(Label) position: Label = null!;
    @property(Label) status: Label = null!;

    private readonly local = new Vec2();
    private finger: number | null = null;
    private tilted = true;

    start (): void {
        if (!CanvasSpace) {
            this.status.string = '请使用支持世界空间 UI 的引擎并开启对应模块';
            return;
        }
        const click = Button.EventType.CLICK;
        this.space.node.on(click, () => {
            this.panel.space = this.panel.space === CanvasSpace.WORLD ? CanvasSpace.SCREEN : CanvasSpace.WORLD;
            this.showMode();
        });
        this.showMode();
        this.tilt.node.on(click, () => {
            this.tilted = !this.tilted;
            this.panel.node.setRotationFromEuler(this.tilted ? 6 : 0, this.tilted ? -20 : 0, 0);
        });
        // This component stays on the camera so it can restore an inactive panel.
        this.pause.on(Node.EventType.TOUCH_START, () => {
            this.panel.node.active = false;
            this.scheduleOnce(() => { this.panel.node.active = true; }, 0.8);
        });
        this.slider.node.on('slide', () => {
            this.amount.string = Math.round(this.slider.progress * 100) + '%';
        });
        this.toggle.node.on('toggle', () => {
            this.status.string = this.toggle.isChecked ? '开关已开启' : '开关已关闭';
        });
        this.pages.node.on('page-turning', () => {
            this.status.string = '已切换到第 ' + (this.pages.getCurrentPageIndex() + 1) + ' 页';
        });
        this.items.forEach((button, i) => button.node.on(click, () => {
            this.status.string = '已选择列表第 ' + (i + 1) + ' 项';
        }));
        this.pad.on(Node.EventType.TOUCH_START, (event: EventTouch) => {
            if (this.finger !== null) return;
            this.finger = event.getID();
            this.drag(event);
        });
        this.pad.on(Node.EventType.TOUCH_MOVE, this.drag, this);
        this.pad.on(Node.EventType.TOUCH_END, this.release, this);
        this.pad.on(Node.EventType.TOUCH_CANCEL, this.release, this);
    }

    private showMode (): void {
        const world = this.panel.space === CanvasSpace.WORLD;
        this.spaceText.string = world ? '切到 SCREEN' : '切到 WORLD';
        this.tilt.interactable = world;
        this.status.string = world ? 'WORLD  ·  世界面板' : 'SCREEN  ·  屏幕面板';
    }

    private drag (event: EventTouch): void {
        if (event.getID() !== this.finger || !this.panel.getLocalPosition(event, this.pad, this.local)) return;
        const { x, y } = this.local;
        const rect = this.pad.getComponent(UITransform)!;
        // Keep the marker visible while still reporting the unclamped position.
        const w = rect.width / 2 - 8;
        const h = rect.height / 2 - 8;
        this.cursor.setPosition(Math.max(-w, Math.min(w, x)), Math.max(-h, Math.min(h, y)));
        this.position.string = `x ${Math.round(x)}   y ${Math.round(y)}`;
    }

    private release (event: EventTouch): void {
        if (event.getID() !== this.finger) return;
        this.finger = null;
        this.status.string = event.type === Node.EventType.TOUCH_CANCEL ? 'CANCEL  ·  已释放触点' : 'END  ·  已松手';
    }
}
