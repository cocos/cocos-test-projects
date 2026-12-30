import { _decorator, Button, Component, Label } from 'cc';

const { ccclass, property } = _decorator;

@ccclass('WorldCamerasQA')
export class WorldCamerasQA extends Component {
    @property(Button) target: Button = null!;
    @property(Label) count: Label = null!;
    private clicks = 0;

    start (): void {
        this.target.node.on(Button.EventType.CLICK, () => {
            this.count.string = String(++this.clicks).padStart(2, '0');
        });
    }
}
