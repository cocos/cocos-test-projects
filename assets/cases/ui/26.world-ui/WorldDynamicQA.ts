import { _decorator, Button, Component, Label, Node } from 'cc';

const { ccclass, property } = _decorator;

@ccclass('WorldDynamicQA')
export class WorldDynamicQA extends Component {
    @property(Button) item: Button = null!;
    @property(Label) caption: Label = null!;
    @property([Node]) slots: Node[] = [];

    start (): void {
        this.item.node.on(Button.EventType.CLICK, () => {
            const fromA = this.item.node.parent === this.slots[0];
            this.item.node.parent = this.slots[fromA ? 1 : 0];
            this.caption.string = fromA ? '移到 A' : '移到 B';
        });
    }
}
