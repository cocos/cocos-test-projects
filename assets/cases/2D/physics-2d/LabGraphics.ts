import { Color, Graphics, Label, Node, UITransform } from 'cc';

const height = 360;
const defaults = {
    fill: '#ffffff', stroke: '#ffffff', width: 1, alpha: 1,
    font: '12px system-ui', align: 'left',
    x: 0, y: 0, cos: 1, sin: 0,
    dash: 0, gap: 0, left: -Infinity, right: Infinity,
};

/** The drawing subset used by the physics labs. Model coordinates start at the top left. */
export class LabGraphics {
    private readonly g: Graphics;
    private readonly labels: Label[] = [];
    private readonly colors = new Map<string, Color>();
    private readonly stack: (typeof defaults)[] = [];
    private state = { ...defaults };
    private labelCount = 0;
    private lastX = 0;
    private lastY = 0;
    private pendingRect: { x: number, y: number, w: number, h: number } | null = null;
    private hasPath = false;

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
        this.stack.length = 0;
        Object.assign(this.state, defaults);
        this.beginPath();
    }

    end () {
        for (let i = this.labelCount; i < this.labels.length; ++i) this.labels[i].node.active = false;
    }

    get fillStyle () { return this.state.fill; }
    set fillStyle (value: string) { this.state.fill = value; }
    get strokeStyle () { return this.state.stroke; }
    set strokeStyle (value: string) { this.state.stroke = value; }
    get lineWidth () { return this.state.width; }
    set lineWidth (value: number) { this.state.width = value; }
    get globalAlpha () { return this.state.alpha; }
    set globalAlpha (value: number) { this.state.alpha = value; }
    get font () { return this.state.font; }
    set font (value: string) { this.state.font = value; }
    get textAlign () { return this.state.align; }
    set textAlign (value: string) { this.state.align = value; }

    private color (hex: string) {
        const alpha = Math.round(255 * this.globalAlpha);
        const key = hex + ':' + alpha;
        let color = this.colors.get(key);
        if (!color) {
            color = new Color().fromHEX(hex);
            color.a = alpha;
            this.colors.set(key, color);
        }
        return color;
    }

    save () { this.stack.push({ ...this.state }); }

    restore () {
        const previous = this.stack.pop();
        if (previous) this.state = previous;
    }

    translate (x: number, y: number) {
        const s = this.state;
        s.x += x * s.cos - y * s.sin;
        s.y += x * s.sin + y * s.cos;
    }

    rotate (angle: number) {
        const { cos, sin } = this.state;
        this.state.cos = cos * Math.cos(angle) - sin * Math.sin(angle);
        this.state.sin = sin * Math.cos(angle) + cos * Math.sin(angle);
    }

    private x (x: number, y: number) {
        const s = this.state;
        return s.x + x * s.cos - y * s.sin;
    }

    private y (x: number, y: number) {
        const s = this.state;
        return height - s.y - x * s.sin - y * s.cos;
    }

    beginPath () {
        this.pendingRect = null;
        this.hasPath = false;
    }

    moveTo (x: number, y: number) {
        this.lastX = this.x(x, y);
        this.lastY = this.y(x, y);
        if (!this.state.dash && this.state.left === -Infinity) this.g.moveTo(this.lastX, this.lastY);
    }

    lineTo (x: number, y: number) {
        const ax = this.lastX;
        const ay = this.lastY;
        const bx = this.lastX = this.x(x, y);
        const by = this.lastY = this.y(x, y);
        const { left, right, dash, gap } = this.state;
        if (left !== -Infinity) {
            // Conveyor chevrons are inside the belt vertically. Trim their tips at its two ends.
            if (Math.max(ax, bx) <= left || Math.min(ax, bx) >= right) return;
            const x1 = Math.min(right, Math.max(left, ax));
            const x2 = Math.min(right, Math.max(left, bx));
            const slope = bx === ax ? 0 : (by - ay) / (bx - ax);
            this.g.moveTo(x1, ay + (x1 - ax) * slope);
            this.g.lineTo(x2, by + (x2 - bx) * slope);
        } else if (dash > 0) {
            const dx = bx - ax;
            const dy = by - ay;
            const length = Math.hypot(dx, dy);
            if (!length) return;
            for (let d = 0; d < length; d += dash + gap) {
                const end = Math.min(d + dash, length);
                this.g.moveTo(ax + dx * d / length, ay + dy * d / length);
                this.g.lineTo(ax + dx * end / length, ay + dy * end / length);
            }
        } else {
            this.g.lineTo(bx, by);
        }
        this.hasPath = true;
    }

    setLineDash (pattern: number[]) {
        this.state.dash = pattern[0] || 0;
        this.state.gap = pattern[1] || 0;
    }

    closePath () { this.g.close(); }

    arc (cx: number, cy: number, radius: number, start: number, end: number) {
        if (end - start >= Math.PI * 2) this.g.circle(this.x(cx, cy), this.y(cx, cy), radius);
        else this.g.arc(this.x(cx, cy), this.y(cx, cy), radius, -start, -end, false);
        this.hasPath = true;
    }

    roundRect (x: number, y: number, w: number, h: number, radius: number) {
        this.g.roundRect(this.x(x, y), this.y(x, y + h), w, h, radius);
        this.hasPath = true;
    }

    // Defer rectangles until we know whether the model wants to draw one or clip to it.
    rect (x: number, y: number, w: number, h: number) {
        this.pendingRect = { x, y, w, h };
    }

    clip () {
        const r = this.pendingRect;
        if (!r) return;
        this.state.left = this.x(r.x, r.y);
        this.state.right = this.x(r.x + r.w, r.y);
        this.pendingRect = null;
    }

    private drawRect () {
        const r = this.pendingRect;
        if (!r) return;
        this.pendingRect = null;
        const { x, y, w, h } = r;
        this.moveTo(x, y);
        this.lineTo(x + w, y);
        this.lineTo(x + w, y + h);
        this.lineTo(x, y + h);
        if (this.state.dash) this.lineTo(x, y);
        else this.closePath();
    }

    fillRect (x: number, y: number, w: number, h: number) {
        this.beginPath();
        this.rect(x, y, w, h);
        this.fill();
    }

    strokeRect (x: number, y: number, w: number, h: number) {
        this.beginPath();
        this.rect(x, y, w, h);
        this.stroke();
    }

    fill () {
        this.drawRect();
        if (!this.hasPath) return;
        this.g.fillColor = this.color(this.fillStyle);
        this.g.fill();
    }

    stroke () {
        this.drawRect();
        if (!this.hasPath) return;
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
        label.node.setPosition(this.x(x, y), this.y(x, y) + size * 0.35);
        label.fontSize = size;
        label.lineHeight = size + 4;
        label.isBold = /600|700|bold/.test(this.font);
        label.color = this.color(this.fillStyle);
        label.string = text;
    }
}
