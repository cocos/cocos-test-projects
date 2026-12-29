import { _decorator, Button, Color, Component, Graphics, Label, Mask, Sprite, SpriteFrame, Texture2D } from 'cc';

const { ccclass, property } = _decorator;

@ccclass('WorldMaskQA')
export class WorldMaskQA extends Component {
    @property([Mask]) masks: Mask[] = [];
    @property([Button]) targets: Button[] = [];
    @property(Graphics) plot: Graphics = null!;
    @property(Button) invert: Button = null!;
    @property(Button) reshape: Button = null!;
    @property(Button) threshold: Button = null!;
    @property(Label) status: Label = null!;

    private readonly texture = new Texture2D();
    private readonly frame = new SpriteFrame();
    private diamond = true;
    private hits = 0;

    start (): void {
        // The vertical bar is opaque. Only the horizontal arms are below 0.75 alpha.
        const pixels = new Uint8Array(64 * 64 * 4);
        for (let y = 0; y < 64; ++y) {
            for (let x = 0; x < 64; ++x) {
                const alpha = x >= 22 && x < 42 ? 255 : y >= 22 && y < 42 ? 128 : 0;
                pixels.set([255, 255, 255, alpha], (y * 64 + x) * 4);
            }
        }
        this.texture.reset({ width: 64, height: 64, format: Texture2D.PixelFormat.RGBA8888 });
        this.texture.uploadData(pixels);
        this.frame.texture = this.texture;
        this.frame.packable = false;
        const image = this.masks[3];
        image.getComponent(Sprite)!.sizeMode = Sprite.SizeMode.CUSTOM;
        image.spriteFrame = this.frame;
        image.alphaThreshold = 0.25;
        this.draw();

        const click = Button.EventType.CLICK;
        this.targets.forEach((button, i) => button.node.on(click, () => {
            this.status.string = `第 ${i + 1} 列命中  ·  累计 ${++this.hits} 次`;
        }));
        this.invert.node.on(click, () => {
            for (const mask of this.masks) mask.inverted = !mask.inverted;
            this.status.string = this.masks[0].inverted ? '已反向  ·  外层矩形仍限制范围' : '已恢复正常遮罩';
        });
        this.reshape.node.on(click, () => {
            this.diamond = !this.diamond;
            this.draw();
            this.status.string = this.diamond ? '已重绘菱形' : '已重绘三角形';
        });
        this.threshold.node.on(click, () => {
            image.alphaThreshold = image.alphaThreshold < 0.5 ? 0.75 : 0.25;
            this.status.string = '图片阈值  ' + image.alphaThreshold;
        });
    }

    private draw (): void {
        const shape = this.masks[2].getComponent(Graphics)!;
        shape.clear();
        shape.moveTo(0, 54);
        shape.lineTo(66, this.diamond ? 0 : -54);
        if (this.diamond) shape.lineTo(0, -54);
        shape.lineTo(-66, this.diamond ? 0 : -54);
        shape.close();
        shape.fill();

        const g = this.plot;
        g.clear();
        g.lineWidth = 3;
        g.strokeColor = new Color(97, 227, 197);
        for (let i = 0; i <= 12; ++i) {
            const x = (i - 6) * 29;
            const y = Math.sin(i * (this.diamond ? 1 : 1.75)) * 16;
            if (i === 0) g.moveTo(x, y);
            else g.lineTo(x, y);
        }
        g.stroke();
    }

    onDestroy (): void {
        this.frame.destroy();
        this.texture.destroy();
    }
}
