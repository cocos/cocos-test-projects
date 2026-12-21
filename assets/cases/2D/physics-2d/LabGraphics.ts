import { Color, Graphics, Label, Node, UITransform } from 'cc';

const height = 360;

/** Model coordinates start at the top left. Reuse captions and colors across frames. */
export class LabGraphics {
    private readonly g: Graphics;
    private readonly labels: Label[] = [];
    private readonly colors = new Map<string, Color>();
    private labelCount = 0;
    fillStyle = '#ffffff';
    strokeStyle = '#ffffff';
    lineWidth = 1;
    font = '12px system-ui';
    textAlign = 'left';

    constructor (private readonly node: Node) {
        this.g = this.child('Geometry').addComponent(Graphics);
    }

    private child (name: string) {
        const child = new Node(name);
        child.layer = this.node.layer;
        this.node.addChild(child);
        return child;
    }

    begin () {
        this.g.clear();
        this.labelCount = 0;
    }

    end () {
        for (let i = this.labelCount; i < this.labels.length; ++i) this.labels[i].node.active = false;
    }

    private color (hex: string, opacity = 1) {
        const alpha = Math.round(255 * opacity);
        const key = hex + ':' + alpha;
        let color = this.colors.get(key);
        if (!color) {
            color = new Color().fromHEX(hex);
            color.a = alpha;
            this.colors.set(key, color);
        }
        return color;
    }

    moveTo (x: number, y: number) { this.g.moveTo(x, height - y); }
    lineTo (x: number, y: number) { this.g.lineTo(x, height - y); }
    closePath () { this.g.close(); }
    circle (x: number, y: number, radius: number) { this.g.circle(x, height - y, radius); }

    fillRect (x: number, y: number, w: number, h: number) {
        this.g.rect(x, height - y - h, w, h);
        this.fill();
    }

    fill (opacity = 1) {
        this.g.fillColor = this.color(this.fillStyle, opacity);
        this.g.fill();
    }

    stroke () {
        this.g.lineWidth = this.lineWidth;
        this.g.strokeColor = this.color(this.strokeStyle);
        this.g.stroke();
    }

    fillText (text: string, x: number, y: number) {
        let label = this.labels[this.labelCount++];
        if (!label) {
            label = this.child('Caption').addComponent(Label);
            label.useSystemFont = true;
            label.enableOutline = true;
            label.outlineColor = new Color(9, 20, 33, 225);
            label.outlineWidth = 1;
            this.labels.push(label);
        }
        const size = Number(/(\d+)px/.exec(this.font)?.[1]) || 12;
        const anchor = this.textAlign === 'center' ? 0.5 : this.textAlign === 'right' ? 1 : 0;
        label.node.active = true;
        label.node.getComponent(UITransform)!.setAnchorPoint(anchor, 0.5);
        label.node.setPosition(x, height - y + size * 0.35);
        label.fontSize = size;
        label.lineHeight = size + 4;
        label.isBold = /600|700|bold/.test(this.font);
        label.color = this.color(this.fillStyle);
        label.string = text;
    }
}
