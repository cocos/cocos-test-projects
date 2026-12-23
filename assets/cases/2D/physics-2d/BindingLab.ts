import { BoxCollider2D, CircleCollider2D, Collider2D, Node, PhysicsSystem2D, RigidBody2D, Vec2 } from 'cc';
import { LabControls } from './LabControls';
import { LabGraphics } from './LabGraphics';

const teal = '#59e2ce';
const amber = '#ffb766';
const white = '#e5f1fc';
const muted = '#a5bed8';

function body (world: Node, name: string, x: number, y: number) {
    const node = new Node(name);
    world.addChild(node);
    node.setPosition(x, y);
    const rb = node.addComponent(RigidBody2D);
    rb.gravityScale = 0;
    rb.fixedRotation = true;
    return rb;
}

function box (node: Node, width: number, height: number, y = 0) {
    const shape = node.addComponent(BoxCollider2D);
    shape.size.set(width, height);
    shape.offset.set(0, y);
    shape.apply();
    return shape;
}

function disc (g: LabGraphics, x: number, y: number, radius: number, color: string) {
    g.fillStyle = color;
    g.circle(x, 360 - y, radius);
    g.fill();
}

// Draw the actual shape in world space. A bound shape and its source node can move apart.
function drawBox (g: LabGraphics, shape: BoxCollider2D, color: string) {
    const points = shape.worldPoints;
    g.fillStyle = color;
    g.moveTo(points[0].x, 360 - points[0].y);
    for (let i = 1; i < points.length; ++i) g.lineTo(points[i].x, 360 - points[i].y);
    g.closePath();
    g.fill();
    // Measure the edge itself because broad-phase bounds may include the polygon skin.
    return Vec2.distance(points[0], points[3]);
}

function compound (world: Node, ui: LabControls, g: LabGraphics) {
    const a = body(world, 'A', 158, 180);
    const b = body(world, 'B', 482, 180);
    const chassisA = box(a.node, 104, 32);
    const chassisB = box(b.node, 104, 32);
    const wing = new Node('Wing');
    a.node.addChild(wing);
    wing.setPosition(0, 24);
    const foil = box(wing, 166, 16);
    foil.attachedRigidBody = a;

    const wheel = new Node('Wheel');
    world.addChild(wheel);
    const circle = wheel.addComponent(CircleCollider2D);
    circle.radius = 24;
    function attach (target: RigidBody2D) {
        const { x, y } = target.node.worldPosition;
        wheel.setWorldPosition(x, y - 40, 0);
        circle.attachedRigidBody = target;
    }

    let paused = false;
    let direction = 1;
    function move () {
        const speed = paused ? 0 : direction * 1.5;
        a.linearVelocity = new Vec2(0, speed);
        b.linearVelocity = new Vec2(0, -speed);
    }
    function reset () {
        a.node.setPosition(158, 180);
        b.node.setPosition(482, 180);
        attach(a);
        paused = false;
        direction = 1;
        move();
    }
    ui.button('transfer', () => circle.body === a ? '圆形换绑到 B' : '圆形换绑到 A',
        () => attach(circle.body === a ? b : a), true);
    ui.button('pause', () => paused ? '继续运动' : '暂停运动', () => { paused = !paused; move(); });
    ui.button('reset', '恢复初始设置', reset);
    reset();
    ui.detail.string = '翼板位于 A 的子节点，圆形位于独立节点。换绑时先把圆形移到目标车身下方，再指定刚体。\n观察圆形跟随哪一侧运动，并比较两个刚体各自的质量。';

    const parts: Collider2D[] = [];
    function panel (target: RigidBody2D, x: number, color: string) {
        const count = target.getAttachedColliders(parts);
        g.fillStyle = '#162b40';
        g.fillRect(x - 154, 0, 308, 360);
        g.fillStyle = color;
        g.fillText('刚体 ' + target.node.name, x, 40);
        g.fillStyle = white;
        g.fillText(`${count} 个碰撞体    ${target.getMass().toFixed(2)} kg`, x, 336);
    }
    return {
        step () {
            if (!paused && (a.node.worldPosition.y - 180) * direction > 52) {
                direction *= -1;
                move();
            }
        },
        draw () {
            g.begin();
            g.font = 'bold 18px system-ui';
            g.textAlign = 'center';
            panel(a, 158, teal);
            panel(b, 482, amber);
            drawBox(g, chassisA, teal);
            drawBox(g, chassisB, amber);
            drawBox(g, foil, '#299b96');
            const { x, y } = circle.worldPosition;
            disc(g, x, y, circle.worldRadius, circle.body === a ? teal : amber);
            disc(g, x, y, 10, '#162b40');
            g.end();
            ui.result.string = `圆形归属 ${circle.body?.node.name}     A / B 碰撞体 ${a.attachedColliderCount} / ${b.attachedColliderCount}     合计质量 ${(a.getMass() + b.getMass()).toFixed(2)} kg`;
        },
        dispose () { /* The scene owns the simulation root and controls. */ },
    };
}

export function createBindingLab (id: 'compound' | 'scale' | 'legacy', world: Node, ui: LabControls, gfx: LabGraphics) {
    if (id === 'compound') return compound(world, ui, gfx);

    const a = body(world, 'A', 284, 165);
    const boxes = [88, 0, -88].map(y => box(a.node, 64, 32, y));
    const middle = boxes[1];
    // The legacy case deliberately leaves all three colliders on their default path.
    const b = id === 'scale' ? body(world, 'B', 544, 165) : null;
    ui.button('scale', () => a.node.scale.x === 1 ? 'A 横向放大至 2 倍' : 'A 恢复 1 倍',
        () => a.node.setScale(a.node.scale.x === 1 ? 2 : 1, 1, 1), true);
    if (b) {
        middle.attachedRigidBody = b;
        boxes[2].attachedRigidBody = a;
        ui.button('apply', '中间盒执行 apply()', () => middle.apply());
        ui.button('unbind', () => middle.body === b ? '解除中间盒绑定' : '重新绑定到 B',
            () => { middle.attachedRigidBody = middle.body === b ? null : b; });
    }
    ui.button('reset', '恢复初始设置', () => {
        a.node.setScale(1, 1, 1);
        if (b) {
            if (middle.body === b) middle.apply();
            else middle.attachedRigidBody = b;
        }
    });
    ui.detail.string = b
        ? '三个盒子都在节点 A 上。先横向放大，观察哪两个盒子变宽。\n对中间盒调用 apply() 可重新采样。解除绑定后，它会使用同节点刚体 A。'
        : '三个盒子均为 64 × 32，密度为 1，沿用同节点的默认绑定。\n横向放大后，检查三个采样点是否全部命中，以及总质量是否翻倍。';

    const p = PhysicsSystem2D.instance;
    const probe = new Vec2();
    return {
        step () {},
        draw () {
            gfx.begin();
            gfx.font = '16px system-ui';
            gfx.fillStyle = muted;
            gfx.fillText('绑定方式', 24, 35);
            gfx.fillText('世界轮廓', 252, 35);
            gfx.fillText('宽度', 393, 35);
            gfx.fillText('中心右侧 48 px', 495, 35);
            let hits = 0;
            boxes.forEach((shape, i) => {
                const { x, y } = a.node.worldPosition;
                probe.set(x + 48, y + shape.offset.y);
                const hit = p.testPoint(probe).includes(shape);
                if (hit) ++hits;
                const line = 360 - probe.y;
                gfx.fillStyle = '#162b40';
                gfx.fillRect(0, line - 36, 640, 72);
                const color = shape.body === a ? teal : amber;
                const width = drawBox(gfx, shape, color);
                disc(gfx, probe.x, probe.y, 7, '#132539');
                disc(gfx, probe.x, probe.y, 4, hit ? '#93ff91' : '#ff8585');
                gfx.fillStyle = color;
                const explicit = b && shape.attachedRigidBody;
                gfx.fillText(`${i + 1}   ${explicit ? '显式' : '默认'} → ${shape.body?.node.name}`, 24, line + 6);
                gfx.fillStyle = white;
                gfx.fillText(`${Math.round(width)} px`, 393, line + 6);
                gfx.fillText(hit ? '命中' : '未命中', 520, line + 6);
            });
            gfx.end();
            const massB = b ? (b.attachedColliderCount ? `    B 质量 ${b.getMass().toFixed(2)} kg` : '    B 无碰撞体') : '';
            ui.result.string = `A 横向 ${a.node.scale.x} 倍    A 质量 ${a.getMass().toFixed(2)} kg${massB}    testPoint 命中 ${hits} / 3`;
        },
        dispose () { /* The scene owns the simulation root and controls. */ },
    };
}
