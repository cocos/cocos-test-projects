import { _decorator, Button, Component, Label, Layout, UITransform } from 'cc';

const { ccclass, property } = _decorator;

@ccclass('WorldLayoutQA')
export class WorldLayoutQA extends Component {
    @property(UITransform) panel: UITransform = null!;
    @property(Layout) grid: Layout = null!;
    @property(Button) resize: Button = null!;
    @property(Label) status: Label = null!;

    start (): void {
        this.resize.node.on(Button.EventType.CLICK, () => {
            const wide = this.panel.width === 536;
            this.panel.width = wide ? 372 : 536;
            this.status.string = wide ? '宽 372  ·  展开' : '宽 536  ·  收窄';
        });
    }
}
