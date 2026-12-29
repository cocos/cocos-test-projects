import { _decorator, Button, Camera, Component, Node, gfx, Label, Layers, RenderTexture, Sprite, SpriteFrame } from 'cc';

const { ccclass, property } = _decorator;

@ccclass('WorldCamerasQA')
export class WorldCamerasQA extends Component {
    @property(Node) foreground: Node = null!;
    @property(Camera) secondary: Camera = null!;
    @property(Sprite) monitor: Sprite = null!;
    @property(Button) target: Button = null!;
    @property(Button) toggleForeground: Button = null!;
    @property(Button) visibility: Button = null!;
    @property(Button) resize: Button = null!;
    @property(Label) count: Label = null!;
    @property(Label) foregroundText: Label = null!;
    @property(Label) visibilityText: Label = null!;
    @property(Label) sizeText: Label = null!;

    private readonly texture = new RenderTexture();
    private readonly frame = new SpriteFrame();
    private hits = 0;

    start (): void {
        // Native Direct needs a stencil attachment for Canvas clipping.
        this.texture.initialize({
            width: 320, height: 200,
            passInfo: new gfx.RenderPassInfo(
                [new gfx.ColorAttachment(gfx.Format.RGBA8)],
                new gfx.DepthStencilAttachment(gfx.Format.DEPTH_STENCIL),
            ),
        });
        this.secondary.targetTexture = this.texture;
        this.frame.texture = this.texture;
        this.monitor.spriteFrame = this.frame;
        this.secondary.enabled = true;

        const click = Button.EventType.CLICK;
        this.target.node.on(click, () => {
            this.count.string = '命中次数  ' + (++this.hits);
        });
        this.toggleForeground.node.on(click, () => {
            this.foreground.active = !this.foreground.active;
            this.foregroundText.string = this.foreground.active ? '隐藏挡板' : '显示挡板';
        });
        this.visibility.node.on(click, () => {
            const visible = this.secondary.visibility !== 0;
            this.secondary.visibility = visible ? 0 : Layers.Enum.DEFAULT;
            this.visibilityText.string = visible ? '副相机  /  隐藏' : '副相机  /  可见';
        });
        this.resize.node.on(click, () => {
            const large = this.texture.width === 320;
            this.texture.resize(large ? 640 : 320, large ? 400 : 200);
            this.sizeText.string = large ? '目标  640 × 400' : '目标  320 × 200';
        });
    }

    onDestroy (): void {
        if (this.secondary?.isValid) {
            this.secondary.enabled = false;
            this.secondary.targetTexture = null;
        }
        this.frame.destroy();
        this.texture.destroy();
    }
}
