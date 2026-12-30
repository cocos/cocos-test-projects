import { _decorator, Button, Component, Label } from 'cc';

const { ccclass, property } = _decorator;

@ccclass('WorldPanelQA')
export class WorldPanelQA extends Component {
    @property(Button) action: Button = null!;
    @property(Label) countLabel: Label = null!;
    private clicks = 0;

    start (): void {
        this.action.node.on(Button.EventType.CLICK, () => {
            this.countLabel.string = '点击次数  ' + (++this.clicks);
        });
    }
}
