import { _decorator, Component, EventTouch, Label } from 'cc';

const { ccclass, property } = _decorator;

/** RichText invokes a named method on a component on the same node. */
@ccclass('WorldLinkQA')
export class WorldLinkQA extends Component {
    @property(Label) status: Label = null!;
    onLink (_event: EventTouch, value: string): void {
        this.status.string = '已点击链接 ' + value;
    }
}
