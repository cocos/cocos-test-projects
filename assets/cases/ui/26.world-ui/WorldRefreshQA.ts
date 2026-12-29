import { _decorator, Button, Canvas, Color, Component, Label, Sprite, SpriteFrame, Texture2D } from 'cc';

const { ccclass, property } = _decorator;

// All controls live on a third Canvas. Pressing a button must not dirty the samples.
@ccclass('WorldRefreshQA')
export class WorldRefreshQA extends Component {
    @property(Canvas) cached: Canvas = null!;
    @property([Label]) counts: Label[] = [];
    @property([Sprite]) swatches: Sprite[] = [];
    @property(Button) change: Button = null!;
    @property(Button) upload: Button = null!;
    @property(Button) refresh: Button = null!;
    @property(Button) visible: Button = null!;
    @property(Label) status: Label = null!;

    private count = 0;
    private amber = false;
    private readonly pixels = new Uint8Array(4 * 4 * 4);
    private readonly texture = new Texture2D();
    private readonly frame = new SpriteFrame();

    start (): void {
        this.texture.reset({ width: 4, height: 4, format: Texture2D.PixelFormat.RGBA8888 });
        this.fill();
        this.frame.texture = this.texture;
        this.frame.packable = false;
        // A keeps the white asset and changes its Sprite tint. B reuses a texture.
        this.swatches[1].color = Color.WHITE;
        this.swatches[1].spriteFrame = this.frame;

        const click = Button.EventType.CLICK;
        this.change.node.on(click, () => {
            ++this.count;
            for (const label of this.counts) label.string = String(this.count).padStart(2, '0');
            this.status.string = 'Label 自动标脏，两个面板都应显示新数值';
        });
        this.upload.node.on(click, () => {
            this.amber = !this.amber;
            this.fill();
            this.status.string = `目标为${this.amber ? '橙色' : '青色'}。对比两侧，再点「刷新 B」。`;
        });
        this.refresh.node.on(click, () => {
            this.cached.markWorldDirty();
            this.status.string = '已请求刷新 B，左右颜色应一致';
        });
        this.visible.node.on(click, () => {
            const node = this.cached.node;
            node.active = !node.active;
            this.status.string = node.active ? 'B 已恢复，应显示最新内容' : 'B 已隐藏，可改数字或颜色后再恢复';
        });
    }

    private fill (): void {
        const rgba = this.amber ? [255, 183, 85, 255] : [58, 216, 180, 255];
        this.swatches[0].color = new Color(rgba[0], rgba[1], rgba[2], rgba[3]);
        for (let i = 0; i < this.pixels.length; i += 4) this.pixels.set(rgba, i);
        this.texture.uploadData(this.pixels);
    }

    onDestroy (): void {
        this.frame.destroy();
        this.texture.destroy();
    }
}
