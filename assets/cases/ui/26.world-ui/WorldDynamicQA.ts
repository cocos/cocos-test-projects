import { _decorator, Animation, animation, AnimationClip, Button, Component, instantiate, Label, Node, Prefab } from 'cc';

const { ccclass, property } = _decorator;

@ccclass('WorldDynamicQA')
export class WorldDynamicQA extends Component {
    @property(Prefab) badge: Prefab = null!;
    @property([Node]) slots: Node[] = [];
    @property([Button]) panels: Button[] = [];
    @property([Label]) counters: Label[] = [];
    @property(Node) shield: Node = null!;
    @property(Button) swap: Button = null!;
    @property(Button) block: Button = null!;
    @property(Button) move: Button = null!;
    @property(Button) animate: Button = null!;
    @property(Button) spawn: Button = null!;
    @property(Label) status: Label = null!;

    private token: Node | null = null;
    private readonly clip = new AnimationClip();
    private readonly hits = [0, 0];
    private slot = 0;
    private serial = 0;
    private running = false;

    start (): void {
        this.clip.name = 'Badge motion';
        this.clip.duration = 2;
        this.clip.wrapMode = AnimationClip.WrapMode.Loop;
        const track = new animation.VectorTrack();
        track.componentsCount = 3;
        track.path.toProperty('position');
        track.channels()[0].curve.assignSorted([[0, 0], [0.5, 64], [1.5, -64], [2, 0]]);
        this.clip.addTrack(track);
        this.createBadge();

        const click = Button.EventType.CLICK;
        this.panels.forEach((panel, i) => panel.node.on(click, () => {
            this.counters[i].string = (i ? 'B' : 'A') + '  /  ' + (++this.hits[i]);
            this.status.string = '命中面板 ' + (i ? 'B' : 'A');
        }));
        this.swap.node.on(click, () => {
            for (const panel of this.panels) {
                const root = panel.node.parent!;
                const { x, y, z } = root.position;
                root.setPosition(x, y, -z);
            }
            this.status.string = '前方现在是 ' + (this.panels[0].node.parent!.position.z > 0 ? 'A' : 'B');
        });
        this.block.node.on(click, () => {
            this.shield.active = !this.shield.active;
            this.status.string = this.shield.active ? 'HUD 拦截已开启，中心点击不应计数' : 'HUD 拦截已关闭';
        });
        this.move.node.on(click, () => {
            if (!this.token) return;
            this.slot = 1 - this.slot;
            this.token.parent = this.slots[this.slot];
            this.status.string = '徽章移到面板 ' + (this.slot ? 'B' : 'A');
        });
        this.animate.node.on(click, () => {
            if (!this.token) return;
            const player = this.token.getComponent(Animation)!;
            if (this.running) player.pause();
            else player.play(this.clip.name);
            this.running = !this.running;
            this.status.string = this.running ? '动画播放中，可跨面板移动' : '动画已暂停';
        });
        this.spawn.node.on(click, () => {
            if (this.token) {
                this.token.destroy();
                this.token = null;
                this.running = false;
                this.move.interactable = this.animate.interactable = false;
                this.status.string = '已销毁，再点一次创建新实例';
            } else {
                this.createBadge();
            }
        });
    }

    private createBadge (): void {
        this.token = instantiate(this.badge);
        this.slots[this.slot].addChild(this.token);
        this.token.getComponent(Animation)!.createState(this.clip);
        this.token.getComponentInChildren(Label)!.string = '徽章  ' + (++this.serial);
        this.move.interactable = this.animate.interactable = true;
        this.status.string = '已创建实例 ' + this.serial;
    }

    onDestroy (): void {
        this.clip.destroy();
    }
}
