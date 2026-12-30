import { _decorator, Button, Component, Label, ScrollView } from 'cc';

const { ccclass, property } = _decorator;

@ccclass('WorldScrollQA')
export class WorldScrollQA extends Component {
    @property(ScrollView) scroll: ScrollView = null!;
    @property([Button]) items: Button[] = [];
    @property(Label) status: Label = null!;
    clicks = 0;

    start (): void {
        this.items.forEach((item, index) => {
            item.node.on(Button.EventType.CLICK, () => {
                this.clicks++;
                this.status.string = '选中第 ' + (index + 1) + ' 项  ·  点击 ' + this.clicks + ' 次';
            });
        });
    }
}
