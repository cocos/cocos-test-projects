import { _decorator, Component, Label, Node, UITransform, Widget } from 'cc';

const { ccclass, property } = _decorator;

@ccclass('WorldPanelWidthQA')
export class WorldPanelWidthQA extends Component {
    @property(UITransform) panel: UITransform | null = null;
    @property(Node) button: Node | null = null;
    @property(Label) caption: Label | null = null;

    onEnable (): void {
        this.button?.on('click', this.changeWidth, this);
    }

    onDisable (): void {
        this.button?.off('click', this.changeWidth, this);
    }

    private changeWidth (): void {
        if (!this.panel || !this.caption) return;
        const width = this.panel.width === 800 ? 600 : 800;
        this.panel.width = width;
        // Exercise explicit child alignment, including its walk up to the world Canvas.
        for (const widget of this.panel.node.getComponentsInChildren(Widget)) {
            if (widget.enabledInHierarchy) widget.updateAlignment();
        }
        this.caption.string = width === 800 ? '收窄面板' : '展开面板';
    }
}
