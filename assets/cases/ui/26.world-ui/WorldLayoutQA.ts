import { _decorator, Button, Component, instantiate, Label, Layout, Sprite, SpriteFrame, Texture2D, UIOpacity, UITransform, Widget } from 'cc';

const { ccclass, property } = _decorator;

@ccclass('WorldLayoutQA')
export class WorldLayoutQA extends Component {
    @property(Layout) grid: Layout = null!;
    @property(UITransform) board: UITransform = null!;
    @property(UIOpacity) opacity: UIOpacity = null!;
    @property(Sprite) border: Sprite = null!;
    @property(Sprite) pattern: Sprite = null!;
    @property(Sprite) meter: Sprite = null!;
    @property(Label) status: Label = null!;
    @property(Button) add: Button = null!;
    @property(Button) remove: Button = null!;
    @property(Button) resize: Button = null!;
    @property(Button) fade: Button = null!;

    private readonly texture = new Texture2D();
    private readonly frame = new SpriteFrame();
    private readonly tile = new SpriteFrame();

    start (): void {
        // Use the same texture for SLICED and TILED so that their scaling is easy to compare.
        const pixels = new Uint8Array(32 * 32 * 4);
        for (let y = 0; y < 32; ++y) {
            for (let x = 0; x < 32; ++x) {
                const edge = Math.min(x, y, 31 - x, 31 - y);
                const color = edge < 2 ? [86, 218, 191, 255] : edge < 6 ? [30, 118, 117, 255] : [19, 57, 75, 255];
                pixels.set(color, (y * 32 + x) * 4);
            }
        }
        this.texture.reset({ width: 32, height: 32, format: Texture2D.PixelFormat.RGBA8888 });
        this.texture.uploadData(pixels);
        this.frame.texture = this.texture;
        this.frame.packable = false;
        this.frame.insetLeft = this.frame.insetRight = this.frame.insetTop = this.frame.insetBottom = 6;
        this.tile.texture = this.texture;
        this.tile.packable = false;
        this.border.spriteFrame = this.frame;
        this.pattern.spriteFrame = this.tile;
        // Keep both colors even when only the first tile remains.
        const tileColors = this.grid.node.children.slice(0, 2).map((tile) => tile.getComponent(Sprite)!.color.clone());
        const click = Button.EventType.CLICK;
        this.add.node.on(click, () => {
            const children = this.grid.node.children;
            if (children.length >= 8) return;
            const item = instantiate(children[0]);
            item.getComponent(Sprite)!.color = tileColors[children.length % tileColors.length];
            item.name = 'Tile ' + (children.length + 1);
            item.getComponentInChildren(Label)!.string = String(children.length + 1).padStart(2, '0');
            this.grid.node.addChild(item);
            this.refresh();
        });
        this.remove.node.on(click, () => {
            const children = this.grid.node.children;
            if (children.length <= 1) return;
            const last = children[children.length - 1];
            last.removeFromParent();
            last.destroy();
            this.refresh();
        });
        this.resize.node.on(click, () => {
            this.board.width = this.board.width === 388 ? 256 : 388;
            this.refresh();
        });
        this.fade.node.on(click, () => {
            this.opacity.opacity = this.opacity.opacity === 255 ? 96 : 255;
            this.refresh();
        });
        this.refresh();
    }

    private refresh (): void {
        this.grid.getComponent(Widget)!.updateAlignment();
        this.grid.updateLayout();
        const count = this.grid.node.children.length;
        this.meter.fillRange = count / 8;
        this.border.getComponent(UITransform)!.width = this.board.width - 36;
        this.add.interactable = count < 8;
        this.remove.interactable = count > 1;
        this.status.string = `卡片  ${count} / 8     宽度  ${this.board.width}     透明度  ${this.opacity.opacity}`;
    }

    onDestroy (): void {
        this.tile.destroy();
        this.frame.destroy();
        this.texture.destroy();
    }
}
