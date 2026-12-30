import { _decorator, Button, Component, Label, Node } from 'cc';

const { ccclass, property } = _decorator;

@ccclass('WorldDepthQA')
export class WorldDepthQA extends Component {
    @property(Node) cube: Node = null!;
    @property(Button) button: Button = null!;
    @property(Label) caption: Label = null!;

    start (): void {
        const depths = [-2.3, -0.82, 2.3];
        const labels = ['后方  ·  移到相交处', '相交  ·  移到前方', '前方  ·  移到后方'];
        let step = 0;
        this.button.node.on(Button.EventType.CLICK, () => {
            step = (step + 1) % depths.length;
            const { x, y } = this.cube.position;
            this.cube.setPosition(x, y, depths[step]);
            this.caption.string = labels[step];
        });
    }
}
