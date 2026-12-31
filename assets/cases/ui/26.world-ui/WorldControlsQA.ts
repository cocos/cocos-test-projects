import { _decorator, Canvas, Component, EventTouch, Label, Node, UITransform, Vec2 } from 'cc';

const { ccclass, property } = _decorator;

@ccclass('WorldControlsQA')
export class WorldControlsQA extends Component {
    @property(Canvas) panel: Canvas = null!;
    @property(UITransform) track: UITransform = null!;
    @property(Node) handle: Node = null!;
    @property(Label) position: Label = null!;

    private readonly point = new Vec2();
    private offset = 0;

    start (): void {
        this.handle.on(Node.EventType.TOUCH_START, (event: EventTouch) => {
            if (this.panel.getLocalPosition(event, this.track.node, this.point)) {
                this.offset = this.point.x - this.handle.position.x;
            }
        });
        this.handle.on(Node.EventType.TOUCH_MOVE, (event: EventTouch) => {
            if (!this.panel.getLocalPosition(event, this.track.node, this.point)) return;
            const limit = this.track.width / 2;
            const x = Math.max(-limit, Math.min(limit, this.point.x - this.offset));
            this.handle.setPosition(x, 0, 0);
            this.position.string = '局部 X   ' + Math.round(x);
        });
    }
}
