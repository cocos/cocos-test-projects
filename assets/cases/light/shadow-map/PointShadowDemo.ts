import {
    _decorator, Camera, Color, Component, Graphics, Input, input, KeyCode, EventKeyboard,
    Label, Mesh, MeshRenderer, Node, PointLight, primitives, SphereLight, UITransform, utils,
} from 'cc';

const { ccclass } = _decorator;

@ccclass('PointShadowDemo')
export class PointShadowDemo extends Component {
    private lights: (PointLight | SphereLight)[] = [];
    private balls: Node[] = [];
    private walls: MeshRenderer[] = [];
    private guides: Node[] = [];
    private fineMesh: Mesh | null = null;
    private coarseMesh: Mesh | null = null;
    private elapsed = 0;
    private paused = false;
    private mode = 0;
    private buttons: Label[] = [];
    private caption!: Label;
    private left!: Label;
    private right!: Label;

    start() {
        const root = this.node.scene!;
        for (const name of ['Point', 'Sphere']) {
            const group = root.getChildByName(name)!;
            const source = group.getChildByName(name + ' Light')!;
            this.lights.push(source.getComponent(PointLight) || source.getComponent(SphereLight)!);
            this.balls.push(group.getChildByName('移动球')!);
            this.walls.push(group.getChildByName('跨缝薄板')!.getComponent(MeshRenderer)!);
            this.guides.push(group.getChildByName('接缝标记')!);
        }
        this.coarseMesh = this.walls[0].mesh;
        this.fineMesh = utils.createMesh(primitives.box({ lengthSegments: 48, heightSegments: 20, widthSegments: 2 }));
        this.left = this.label('Point', 22, '#ffca7a');
        this.right = this.label('Sphere', 22, '#82d9ff');
        this.caption = this.label('观察提示', 16, '#c0cedf');
        for (let i = 0; i < 5; ++i) {
            const label = this.label('操作 ' + (i + 1), 16, '#edf4ff');
            const button = new Node('按钮 ' + (i + 1));
            button.layer = this.node.layer;
            this.node.addChild(button);
            button.addComponent(Graphics);
            label.node.parent = button;
            label.node.on(Node.EventType.TOUCH_END, () => this.action(i));
            this.buttons.push(label);
        }
        this.layout();
        this.refresh();
        this.node.on(Node.EventType.SIZE_CHANGED, this.layout, this);
        input.on(Input.EventType.KEY_DOWN, this.key, this);
    }

    private label(name: string, size: number, hex: string): Label {
        const node = new Node(name);
        node.layer = this.node.layer;
        this.node.addChild(node);
        const label = node.addComponent(Label);
        label.fontSize = size;
        label.lineHeight = size + 6;
        label.color = new Color().fromHEX(hex);
        label.overflow = Label.Overflow.SHRINK;
        label.enableWrapText = false;
        node.getComponent(UITransform)!.setContentSize(330, 42);
        return label;
    }

    private layout() {
        const { width, height } = this.node.getComponent(UITransform)!;
        const camera = this.node.scene!.getChildByName('Main Camera')!.getComponent(Camera)!;
        camera.orthoHeight = Math.max(5.6, 8.8 * height / width);
        const center = 4.2 * height / (2 * camera.orthoHeight);
        this.left.node.setPosition(-center, height * 0.5 - 36);
        this.right.node.setPosition(center, height * 0.5 - 36);
        for (const label of [this.left, this.right]) label.node.getComponent(UITransform)!.setContentSize(width * 0.46, 42);
        this.caption.node.setPosition(0, -height * 0.5 + 88);
        this.caption.node.getComponent(UITransform)!.setContentSize(width * 0.96, 36);
        const step = Math.min(164, width * 0.19);
        this.buttons.forEach((label, i) => {
            const button = label.node.parent!;
            button.setPosition((i - 2) * step, -height * 0.5 + 42);
            button.getComponent(UITransform)!.setContentSize(step - 10, 40);
            label.node.getComponent(UITransform)!.setContentSize(step - 10, 40);
            const bg = button.getComponent(Graphics)!;
            bg.clear();
            bg.fillColor = new Color(41, 58, 80);
            bg.roundRect(5 - step / 2, -20, step - 10, 40, 8);
            bg.fill();
        });
    }

    private key(event: EventKeyboard) {
        const i = [KeyCode.KEY_M, KeyCode.SPACE, KeyCode.KEY_S, KeyCode.KEY_P, KeyCode.KEY_G].indexOf(event.keyCode);
        if (i >= 0) this.action(i);
    }

    private action(i: number) {
        if (i === 0) this.mode = (this.mode + 1) % 3;
        if (i === 1) this.paused = !this.paused;
        if (i === 2) {
            const enabled = !this.lights[0].shadowEnabled;
            this.lights.forEach(light => light.shadowEnabled = enabled);
        }
        if (i === 3) {
            const pcf = (this.lights[0].shadowPcf + 1) % 4;
            this.lights.forEach(light => light.shadowPcf = pcf);
        }
        if (i === 4) this.guides.forEach(guide => guide.active = !guide.active);
        this.refresh();
    }

    private refresh() {
        this.left.string = 'POINT  ·  点光源';
        this.right.string = 'SPHERE  ·  球面光源';
        this.caption.string = [
            '观察球影经过红色虚线时是否断裂或漏光。虚线标记两半球的交界 Z = 0。',
            '同一块跨缝薄板，每面只有两个三角形。观察阴影边缘的弯曲、缺口和跳变。',
            '薄板尺寸和灯位相同，改用细分网格。暂停后切换模式，比较相同位置的轮廓。',
        ][this.mode];
        this.buttons[0].string = '[M] ' + ['移动球', '粗网格', '细网格'][this.mode];
        this.buttons[1].string = this.paused ? '[空格] 继续' : '[空格] 暂停';
        this.buttons[2].string = this.lights[0].shadowEnabled ? '[S] 阴影开' : '[S] 阴影关';
        this.buttons[3].string = '[P] ' + ['硬阴影', 'PCF 2×2', 'PCF 3×3', 'PCF 5×5'][this.lights[0].shadowPcf];
        this.buttons[4].string = this.guides[0].active ? '[G] 标记开' : '[G] 标记关';
        this.balls.forEach(ball => ball.active = this.mode === 0);
        this.walls.forEach(wall => {
            wall.mesh = this.mode === 2 ? this.fineMesh : this.coarseMesh;
            wall.node.active = this.mode !== 0;
        });
        this.update(0);
    }

    update(dt: number) {
        if (!this.paused) this.elapsed += dt;
        const z = Math.sin(this.elapsed * 0.85);
        for (const ball of this.balls) ball.setPosition(0.05, 0.91, z * 1.38);
        for (const wall of this.walls) wall.node.setPosition(-0.32, 0.84, z * 0.75);
    }

    onDestroy() {
        input.off(Input.EventType.KEY_DOWN, this.key, this);
        this.node.off(Node.EventType.SIZE_CHANGED, this.layout, this);
        this.fineMesh?.destroy();
    }
}
