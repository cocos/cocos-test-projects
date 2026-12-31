import { _decorator, Component, Label, Node } from 'cc';

const { ccclass, property } = _decorator;

@ccclass('GlassDeckViewQA')
export class GlassDeckViewQA extends Component {
    @property(Node) cameraNode: Node | null = null;
    @property(Node) frontView: Node | null = null;
    @property(Node) sideView: Node | null = null;
    @property(Node) viewButton: Node | null = null;
    @property(Label) caption: Label | null = null;

    private viewingFromSide = false;

    onEnable (): void {
        this.viewButton?.on('click', this.switchView, this);
    }

    onDisable (): void {
        this.viewButton?.off('click', this.switchView, this);
    }

    private switchView (): void {
        const viewpoint = this.viewingFromSide ? this.frontView : this.sideView;
        if (!viewpoint || !this.cameraNode || !this.caption) return;
        this.cameraNode.setWorldPosition(viewpoint.worldPosition);
        this.cameraNode.setWorldRotation(viewpoint.worldRotation);
        this.viewingFromSide = !this.viewingFromSide;
        this.caption.string = this.viewingFromSide ? '返回正视' : '侧看层距';
    }
}
