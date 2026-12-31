import { _decorator, Button, Component, Label, Mask } from 'cc';

const { ccclass, property } = _decorator;

@ccclass('WorldMaskQA')
export class WorldMaskQA extends Component {
    @property(Mask) mask: Mask = null!;
    @property(Button) target: Button = null!;
    @property(Button) invert: Button = null!;
    @property(Label) status: Label = null!;
    @property(Label) caption: Label = null!;
    hits = 0;

    start (): void {
        this.target.node.on(Button.EventType.CLICK, () => {
            this.status.string = '命中次数  ' + (++this.hits);
        });
        this.invert.node.on(Button.EventType.CLICK, () => {
            this.mask.inverted = !this.mask.inverted;
            this.caption.string = this.mask.inverted ? '还原椭圆' : '反向椭圆';
        });
    }
}
