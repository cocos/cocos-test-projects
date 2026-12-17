import { _decorator, BoxCollider2D, Color, Component, Graphics, Label, Node, PhysicsSystem2D, UITransform, Vec2 } from 'cc';

const { ccclass } = _decorator;
const colors = [new Color(79, 222, 222), new Color(255, 166, 94)];
const sweep = new Color(195, 175, 255);
const muted = new Color(155, 175, 202);
const radius = 46;

@ccclass('Physics2DLab')
export class Physics2DLab extends Component {
    private boxes: BoxCollider2D[] = [];
    private initial: { angle: number, x: number }[] = [];
    private angles: Label[] = [];
    private drawing!: Graphics;
    private result!: Label;
    private gapButton!: Label;
    private gap = false;
    private dirty = true;

    protected start () {
        this.boxes = this.getComponents(BoxCollider2D);
        if (this.boxes.length !== 2 || !('angle' in this.boxes[0])) {
            this.label('Setup', 'This scene needs two BoxCollider2D components with angle support.', 0, 0, 22);
            this.enabled = false;
            return;
        }
        this.initial = this.boxes.map(box => ({ angle: box.angle, x: box.offset.x }));
        this.drawing = this.child('Geometry').addComponent(Graphics);

        const physics = PhysicsSystem2D.instance;
        const builtin = physics.supportsColliderIntersections;
        const backend = builtin ? 'Builtin' : physics.supportsShapeCast ? 'Box2D v3' : 'Box2D v2';
        this.label('Title', 'Twin collider lab   /   ' + backend, 0, 274, 30);
        const hint = builtin ? 'White dots mark intersections. Each colored line follows its box tangent.'
            : physics.supportsShapeCast ? 'Open the gap to compare a ray and a circle moving down the same line.'
                : 'Open the gap to let the ray through. Switch to Box2D v3 to compare a circle cast.';
        this.label('Hint', hint, 0, 228, 19, muted);
        this.angles = [this.label('A', '', -300, 137, 24, colors[0]), this.label('B', '', 300, 137, 24, colors[1])];
        this.result = this.label('Result', '', 0, -196, 21);

        this.button('Rotate A +15°', -300, colors[0], () => this.rotate(0));
        this.button('Rotate B +15°', -100, colors[1], () => this.rotate(1));
        this.gapButton = this.button('Open gap', 100, Color.WHITE, () => this.setGap(!this.gap));
        this.button('Reset', 300, Color.WHITE, () => {
            this.boxes.forEach((box, i) => { box.angle = this.initial[i].angle; });
            this.setGap(false);
        });
    }

    private rotate (index: number) {
        const box = this.boxes[index];
        box.angle = (box.angle + 15) % 360;
        box.apply();
        this.dirty = true;
    }

    private setGap (open: boolean) {
        this.gap = open;
        this.gapButton.string = open ? 'Close gap' : 'Open gap';
        this.boxes.forEach((box, i) => {
            box.offset.x = this.initial[i].x + (open ? (i === 0 ? -116 : 116) : 0);
            box.apply();
        });
        this.dirty = true;
    }

    // Read the backend's world geometry after the change, without rotating the shared node.
    protected lateUpdate () {
        if (!this.dirty) return;
        this.dirty = false;
        const g = this.drawing;
        g.clear();
        g.fillColor = new Color(34, 50, 73);
        for (const x of [-300, -100, 100, 300]) {
            g.roundRect(x - 91, -278, 182, 58, 12);
            g.fill();
        }

        // DoubleBox has unit scale and no rotation, so only the origin needs to be removed.
        const { x, y } = this.node.worldPosition;
        const physics = PhysicsSystem2D.instance;
        const intersections = physics.supportsColliderIntersections
            ? physics.intersectColliders(this.boxes[0], this.boxes[1]) : null;
        this.boxes.forEach((box, i) => {
            this.angles[i].string = (i === 0 ? 'A    ' : 'B    ') + box.angle + '°';
            const points = box.worldPoints;
            if (!points.length) return;
            g.moveTo(points[0].x - x, points[0].y - y);
            for (const p of points.slice(1)) g.lineTo(p.x - x, p.y - y);
            g.close();
            const c = colors[i];
            g.fillColor = new Color(c.r, c.g, c.b, 54);
            g.fill();
            g.strokeColor = c;
            g.lineWidth = 2;
            g.stroke();
        });

        if (intersections) {
            for (const { point, tangentsA, tangentsB } of intersections.points) {
                const px = point.x - x;
                const py = point.y - y;
                [tangentsA, tangentsB].forEach((directions, i) => {
                    g.strokeColor = colors[i];
                    g.lineWidth = 5;
                    for (const t of directions) {
                        g.moveTo(px - t.x * 22, py - t.y * 22);
                        g.lineTo(px + t.x * 22, py + t.y * 22);
                        g.stroke();
                    }
                });
                this.mark(px, py, Color.WHITE);
            }
            const first = intersections.points[0]?.point;
            this.result.string = 'Intersections   ' + intersections.points.length
                + (first ? '      /      First world point   (' + first.x.toFixed(1) + ', ' + first.y.toFixed(1) + ')' : '');
            return;
        }

        // Start above even a vertical box (half diagonal 126) plus the sweep radius.
        const from = new Vec2(x, y + 180);
        const to = new Vec2(x, y - 130);
        const ray = physics.raycast(from, to)[0];
        g.strokeColor = muted;
        g.lineWidth = 2;
        for (let h = from.y - y; h > to.y - y; h -= 14) {
            g.moveTo(0, h);
            g.lineTo(0, h - 7);
        }
        g.stroke();
        this.mark(0, (ray ? ray.point.y : to.y) - y, Color.WHITE);
        this.result.string = ray ? 'Ray   BLOCKED' : 'Ray   CLEAR';
        if (physics.supportsShapeCast) {
            const hit = physics.shapeCast({ type: 'circle', radius }, from, to)[0];
            // The sweep fraction locates the circle center. The hit point lies on its rim.
            const centerY = from.y + (to.y - from.y) * (hit ? hit.fraction : 1);
            g.strokeColor = sweep;
            g.lineWidth = 3;
            g.circle(0, centerY - y, radius);
            g.stroke();
            if (hit) this.mark(hit.point.x - x, hit.point.y - y, sweep);
            this.result.string += '      /      Circle r' + radius + (hit ? '   BLOCKED' : '   CLEAR');
        }
    }

    private mark (x: number, y: number, color: Color) {
        this.drawing.fillColor = color;
        this.drawing.circle(x, y, 5);
        this.drawing.fill();
    }

    private child (name: string) {
        const node = new Node(name);
        node.layer = this.node.layer;
        this.node.addChild(node);
        return node;
    }

    private label (name: string, text: string, x: number, y: number, size: number, color = Color.WHITE) {
        const node = this.child(name);
        node.setPosition(x, y);
        const label = node.addComponent(Label);
        label.string = text;
        label.fontSize = size;
        label.lineHeight = size + 8;
        label.color = color;
        return label;
    }

    private button (text: string, x: number, color: Color, action: () => void) {
        const label = this.label(text, text, x, -249, 21, color);
        label.overflow = Label.Overflow.CLAMP;
        label.node.getComponent(UITransform)!.setContentSize(182, 58);
        label.node.on(Node.EventType.TOUCH_END, action);
        return label;
    }
}
