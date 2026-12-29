import { _decorator, Component, Label, Node, Slider } from 'cc';
const { ccclass, property } = _decorator;

@ccclass('WorldPanelQA')
export class WorldPanelQA extends Component {
    @property(Node) action: Node | null = null;
    @property(Label) countLabel: Label | null = null;
    @property(Slider) positionSlider: Slider | null = null;
    @property(Node) foreground: Node | null = null;
    private clicks = 0;

    onEnable (): void {
        this.action?.on('click', this.onClick, this);
        this.positionSlider?.node.on('slide', this.moveOccluder, this);
        this.moveOccluder();
    }
    onDisable (): void {
        this.action?.off('click', this.onClick, this);
        this.positionSlider?.node.off('slide', this.moveOccluder, this);
    }
    private onClick (): void {
        if (this.countLabel) this.countLabel.string = '点击次数   ' + (++this.clicks);
    }
    private moveOccluder (): void {
        if (!this.foreground || !this.positionSlider) return;
        const p = this.foreground.position;
        this.foreground.setPosition((this.positionSlider.progress - 0.5) * 4.3, p.y, p.z);
    }
}
