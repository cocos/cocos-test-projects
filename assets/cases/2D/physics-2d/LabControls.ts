import { Color, Graphics, Label, Node, selector, UITransform } from 'cc';

const primary = new Color(32, 113, 109);
const secondary = new Color(37, 56, 80);
const white = new Color(229, 241, 252);
const muted = new Color(165, 190, 216);

export function backendName (): string {
    switch (selector.id) {
    case 'builtin': return 'Builtin';
    case 'box2d': return 'Box2D v2 · JS';
    case 'box2d-wasm': return 'Box2D v2 · WASM';
    case 'box2d-jsb': return 'Box2D v2 · JSB';
    case 'box2d-v3': return 'Box2D v3';
    default: return selector.id;
    }
}

export class LabControls {
    readonly view: UITransform;
    readonly result: Label;
    readonly detail: Label;
    private count = 0;
    private readonly refresh: (() => void)[] = [];

    constructor (private readonly root: Node, title: string, backend: string, hint: string) {
        this.label('Title', title, 32, 588, 640, 46, 30, white).isBold = true;
        this.label('Hint', hint, 32, 548, 890, 32, 17, muted);
        this.label('Backend', backend, 702, 588, 226, 36, 20, new Color(107, 227, 205));
        this.result = this.label('Result', '', 32, 118, 896, 42, 19, white);
        this.detail = this.label('Detail', '', 32, 52, 896, 90, 16, muted);
        this.view = this.child('View', 32, 152).addComponent(UITransform);
        this.view.setAnchorPoint(0, 0);
        this.view.setContentSize(640, 360);
    }

    private child (name: string, x: number, y: number) {
        const node = new Node(name);
        node.layer = this.root.layer;
        node.setPosition(x - 480, y - 320);
        this.root.addChild(node);
        return node;
    }

    private label (id: string, text: string, x: number, y: number, w: number, h: number, size: number, color: Color) {
        const node = this.child(id, x, y);
        const label = node.addComponent(Label);
        label.string = text;
        label.color = color;
        label.overflow = Label.Overflow.SHRINK;
        label.horizontalAlign = Label.HorizontalAlign.LEFT;
        label.fontSize = size;
        label.lineHeight = size + 5;
        const ui = node.getComponent(UITransform)!;
        ui.setContentSize(w, h);
        ui.setAnchorPoint(0, 0.5);
        return label;
    }

    button (id: string, title: string | (() => string), action: () => void, main = false) {
        const y = id === 'reset' ? 174 : 490 - this.count++ * 45;
        const node = this.child(id, 815, y);
        const g = node.addComponent(Graphics);
        g.fillColor = main ? primary : secondary;
        g.roundRect(-113, -19, 226, 38, 7);
        g.fill();
        node.getComponent(UITransform)!.setContentSize(226, 38);
        const caption = new Node('Label');
        caption.layer = node.layer;
        node.addChild(caption);
        const label = caption.addComponent(Label);
        label.color = white;
        label.fontSize = 17;
        label.lineHeight = 24;
        if (typeof title === 'string') label.string = title;
        else this.refresh.push(() => { label.string = title(); });
        node.on(Node.EventType.TOUCH_END, () => {
            action();
            this.update();
        });
        return node;
    }

    update () {
        for (const refresh of this.refresh) refresh();
    }
}
