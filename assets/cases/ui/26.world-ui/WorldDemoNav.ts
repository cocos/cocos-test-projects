import { _decorator, Button, Camera, Canvas, Color, Component, director, Label, Layers, Node, Sprite, SpriteFrame, UITransform, view, Widget } from 'cc';

const { ccclass, property } = _decorator;

const scenes = [
    ['WorldPanel', '基础交互', '点击计数按钮，拖动滑杆移动遮挡物'],
    ['WorldControls', '控件与触点', '切换空间后，重试链接、翻页与双指拖动'],
    ['WorldRefresh', '面板刷新', '先点「两侧改色」，再点「刷新 B」，比较两个面板'],
    ['WorldCameras', '相机与遮挡', '点击橙色挡板，观察后方按钮计数和右侧监视器'],
    ['CanvasBounds', '边界裁剪', '点击面板改变尺寸，观察边界外的色块'],
    ['WorldPanelComparison', '采样和混合', '比较细线与半透明色块，点击按钮调整布局'],
    ['HarborGlass', '玻璃夹层', '点击标牌切换观察位置，确认玻璃的前后顺序'],
    ['WorldLayout', '布局与样式', '增删卡片，收窄容器，检查重排与透明度'],
    ['WorldWidgets', '组合控件', '改变进度、滚动列表并上下翻页'],
    ['WorldMask', '遮罩与绘制', '点击色块和角落，比较裁剪与拾取范围'],
    ['WorldDynamic', '动态面板', '移动预制体，切换遮挡，观察点击归属'],
];

/** A normal SCREEN overlay, independent of the camera that draws the world. */
@ccclass('WorldDemoNav')
export class WorldDemoNav extends Component {
    @property(SpriteFrame) white: SpriteFrame = null!;

    start (): void {
        const scene = this.node.scene!;
        const index = scenes.findIndex(([name]) => name === scene.name);
        if (index < 0) return;
        const root = new Node('Screen HUD');
        root.active = false;
        root.layer = Layers.Enum.UI_2D;
        scene.addChild(root);
        const size = view.getVisibleSize();
        root.setPosition(size.width / 2, size.height / 2, 0);
        root.addComponent(UITransform).setContentSize(size);
        const cameraNode = new Node('HUD Camera');
        root.addChild(cameraNode);
        cameraNode.setPosition(0, 0, 1000);
        const camera = cameraNode.addComponent(Camera);
        camera.priority = 1 << 29;
        camera.projection = Camera.ProjectionType.ORTHO;
        camera.orthoHeight = size.height / 2;
        camera.near = 0.1;
        camera.far = 2000;
        camera.clearFlags = Camera.ClearFlag.DEPTH_ONLY;
        camera.visibility = root.layer;
        root.addComponent(Canvas).cameraComponent = camera;

        const bar = this.block(root, 'Navigation', 0, 960, 42, '#0C172C');
        const align = bar.addComponent(Widget);
        align.isAlignTop = true;
        align.top = 0;

        const jump = (dir: number): void => {
            const target = scenes[(index + dir + scenes.length) % scenes.length][0];
            if (!director.loadScene(target)) hint.string = `请在构建列表勾选 ${target}.scene`;
        };
        const hint = this.caption(bar, scenes[index][2], 140, 472, '#BDD0E5', 15);
        this.caption(bar, `${String(index + 1).padStart(2, '0')} / ${scenes.length}   ${scenes[index][1]}`, -242, 272, '#E1F1FC', 18);
        for (const dir of [-1, 1]) {
            const side = this.block(bar, dir < 0 ? 'Previous' : 'Next', dir * 424, 96, 32, '#1F4559');
            side.addComponent(Button);
            this.caption(side, dir < 0 ? '‹  上一个' : '下一个  ›', 0, 96, '#88F0CE', 16);
            side.on(Button.EventType.CLICK, () => jump(dir), this);
        }
        root.active = true;
    }

    private block (parent: Node, name: string, x: number, w: number, h: number, hex: string): Node {
        const n = new Node(name);
        n.layer = parent.layer;
        parent.addChild(n);
        n.setPosition(x, 0);
        n.addComponent(UITransform).setContentSize(w, h);
        const sprite = n.addComponent(Sprite);
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        sprite.spriteFrame = this.white;
        sprite.color = new Color().fromHEX(hex);
        return n;
    }

    private caption (parent: Node, text: string, x: number, w: number, hex: string, size: number): Label {
        const n = new Node('Caption');
        n.layer = parent.layer;
        parent.addChild(n);
        n.setPosition(x, 0);
        n.addComponent(UITransform).setContentSize(w, 32);
        const label = n.addComponent(Label);
        label.fontSize = size;
        label.lineHeight = size + 2;
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        label.overflow = Label.Overflow.CLAMP;
        label.enableWrapText = false;
        label.string = text;
        label.color = new Color().fromHEX(hex);
        return label;
    }
}
