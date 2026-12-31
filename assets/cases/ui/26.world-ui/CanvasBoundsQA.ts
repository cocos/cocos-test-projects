import { _decorator, Button, Canvas, Component, Label, UITransform } from 'cc';

const { ccclass, property } = _decorator;

@ccclass('CanvasBoundsQA')
export class CanvasBoundsQA extends Component {
    @property(Canvas) panel: Canvas = null!;
    @property(Button) resize: Button = null!;
    @property(Button) outside: Button = null!;
    @property(Label) readout: Label = null!;

    start (): void {
        const rect = this.panel.getComponent(UITransform)!;
        this.resize.node.on(Button.EventType.CLICK, () => {
            rect.width = rect.width === 400 ? 640 : 400;
            this.readout.string = rect.width === 400 ? '宽 400  ·  点击展开' : '宽 640  ·  点击收起';
        });
        this.outside.node.on(Button.EventType.CLICK, () => {
            this.readout.string = '已命中绿色按钮';
        });
    }
}
