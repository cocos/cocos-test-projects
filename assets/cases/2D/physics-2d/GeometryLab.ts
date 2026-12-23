import * as cc from 'cc';
import { LabControls } from './LabControls';
import { LabGraphics } from './LabGraphics';

type Point = { x: number; y: number };
type Shape = cc.BoxCollider2D | cc.CircleCollider2D | cc.PolygonCollider2D;
type Spec = Point & ({ width: number; height: number } | { radius: number } | { points: number[][] });
const height = 360;
const outlineWidth = 2;
const aColor = '#78d4f4';
const bColor = '#f2be76';
const sharedColor = '#b5efb9';
const presets = {
    cross: [{ x: 320, y: 180, width: 220, height: 84 }, { x: 320, y: 180, width: 84, height: 220 }],
    contained: [{ x: 320, y: 180, width: 250, height: 160 }, { x: 320, y: 180, radius: 45 }],
    edge: [{ x: 270, y: 180, width: 100, height: 120 }, { x: 370, y: 180, width: 100, height: 80 }],
    tangent: [{ x: 240, y: 180, radius: 50 }, { x: 335, y: 180, width: 90, height: 120 }],
    coincident: [{ x: 320, y: 180, radius: 65 }, { x: 320, y: 180, radius: 65 }],
    polygon: [
        { x: 275, y: 180, points: [[-90, -70], [90, -70], [90, -15], [20, -15], [20, 70], [-90, 70]] },
        { x: 308, y: 184, radius: 55 },
    ],
};

function format (value: number) {
    return String(Number(value.toFixed(2)));
}

function vectorText ({ x, y }: Point) {
    return `(${format(x)}, ${format(y)})`;
}

function makeCollider (scene: cc.Node, name: string, spec: Spec): Shape {
    const node = new cc.Node(name);
    node.setPosition(spec.x, spec.y, 0);
    scene.addChild(node);
    let collider: Shape;
    if ('radius' in spec) {
        collider = node.addComponent(cc.CircleCollider2D);
        collider.radius = spec.radius;
    } else if ('points' in spec) {
        collider = node.addComponent(cc.PolygonCollider2D);
        collider.points = spec.points.map(([x, y]) => new cc.Vec2(x, y));
    } else {
        collider = node.addComponent(cc.BoxCollider2D);
        collider.size.set(spec.width, spec.height);
    }
    collider.apply();
    return collider;
}

function drawOutline (ctx: LabGraphics, shape: Shape, color: string) {
    if ('worldPoints' in shape) {
        const points = shape.worldPoints;
        if (points.length === 0) return;
        ctx.moveTo(points[0].x, height - points[0].y);
        for (const point of points.slice(1)) ctx.lineTo(point.x, height - point.y);
        ctx.closePath();
    } else {
        const center = shape.worldPosition;
        ctx.circle(center.x, height - center.y, shape.worldRadius);
    }
    ctx.fillStyle = color;
    ctx.fill(0.15);
    ctx.strokeStyle = color;
    ctx.lineWidth = outlineWidth;
    ctx.stroke();
}

function drawArrow (ctx: LabGraphics, from: Point, direction: Point, length: number, color: string) {
    const x = from.x + length * direction.x;
    const y = height - from.y - length * direction.y;
    const tip = 5;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.moveTo(from.x, height - from.y);
    ctx.lineTo(x, y);
    ctx.lineTo(x - tip * direction.x + tip * direction.y, y + tip * direction.y + tip * direction.x);
    ctx.moveTo(x, y);
    ctx.lineTo(x - tip * direction.x - tip * direction.y, y + tip * direction.y - tip * direction.x);
    ctx.stroke();
}

export function createIntersectionLab (world: cc.Node, ui: LabControls, ctx: LabGraphics) {
    const physics = cc.PhysicsSystem2D.instance;
    const keys = Object.keys(presets) as (keyof typeof presets)[];
    const titles = ['交叉盒子', '完全包含', '共边', '相切', '圆周重合', '凹多边形'];
    let index = 0;
    let a: Shape;
    let b: Shape;
    function load (next: number) {
        index = next;
        a?.node.destroy();
        b?.node.destroy();
        const [left, right] = presets[keys[index]];
        a = makeCollider(world, '轮廓 A', left);
        b = makeCollider(world, '轮廓 B', right);
        draw();
    }
    function move (event: cc.EventTouch) {
        const at = event.getUILocation();
        const point = ui.view.convertToNodeSpaceAR(new cc.Vec3(at.x, at.y, 0));
        // All movable presets are centered on B. Leave room for the outline on each edge.
        const bounds = b.worldAABB;
        const insetX = (bounds.width + outlineWidth) / 2;
        const insetY = (bounds.height + outlineWidth) / 2;
        b.node.setPosition(
            cc.math.clamp(point.x, insetX, ui.view.width - insetX),
            cc.math.clamp(point.y, insetY, ui.view.height - insetY),
            0,
        );
        draw();
    }
    ui.view.node.on(cc.Node.EventType.TOUCH_START, move);
    ui.view.node.on(cc.Node.EventType.TOUCH_MOVE, move);
    ui.button('preset', () => '轮廓   ' + titles[index], () => load((index + 1) % keys.length), true);
    ui.button('reset', '恢复初始设置', () => load(0));
    load(0);

    function draw () {
        const result = physics.intersectColliders(a, b);
        const { points, segments, overlaps, coincidentBoundary } = result;
        const text = `${overlaps ? '轮廓重叠或相接' : '分离'} · ${points.length} 个边界交点 · ${segments.length} 段共边`
            + (coincidentBoundary ? ' · 两个圆的整条圆周重合' : '');
        const rows = points.map(({ point, tangentsA, tangentsB }, i) => (
            `${i + 1}. ${vectorText(point)}    A ${tangentsA.map(vectorText).join(' / ')}    B ${tangentsB.map(vectorText).join(' / ')}`
        ));
        for (const { start, end, tangentA, tangentB } of segments) {
            rows.push(`共边 ${vectorText(start)} → ${vectorText(end)}    A ${vectorText(tangentA)}    B ${vectorText(tangentB)}`);
        }
        if (!rows.length && overlaps && !coincidentBoundary) rows.push('这组形状有重叠，边界没有交点。');
        ui.result.string = text;
        ui.detail.string = rows.join('\n');
        ctx.begin();
        drawOutline(ctx, a, aColor);
        drawOutline(ctx, b, bColor);
        ctx.fillStyle = '#c9dcee';
        ctx.font = '12px system-ui';
        ctx.fillText('A', a.node.worldPosition.x - 16, height - a.node.worldPosition.y + 3);
        ctx.fillText('B', b.node.worldPosition.x + 9, height - b.node.worldPosition.y + 3);
        for (const { start, end, tangentA, tangentB } of result.segments) {
            ctx.strokeStyle = sharedColor;
            ctx.lineWidth = 5;
            ctx.moveTo(start.x, height - start.y);
            ctx.lineTo(end.x, height - end.y);
            ctx.stroke();
            drawArrow(ctx, { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }, tangentA, 25, aColor);
            drawArrow(ctx, { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }, tangentB, 25, bColor);
        }
        for (const [i, { point, tangentsA, tangentsB }] of result.points.entries()) {
            for (const tangent of tangentsA) drawArrow(ctx, point, tangent, 27, aColor);
            for (const tangent of tangentsB) drawArrow(ctx, point, tangent, 27, bColor);
            ctx.fillStyle = '#eef8fc';
            ctx.circle(point.x, height - point.y, 4);
            ctx.fill();
            ctx.fillText(String(i + 1), point.x + 7, height - point.y - 7);
        }
        ctx.end();
    }
}

export function createBoxAngleLab (scene: cc.Node, ui: LabControls, ctx: LabGraphics) {
    const initial = { angleA: -25, angleB: 35, nodeAngle: 0 };
    const angles = { ...initial };
    const physics = cc.PhysicsSystem2D.instance;
    const node = new cc.Node('同节点双盒');
    node.setPosition(320, 174, 0);
    scene.addChild(node);
    const body = node.addComponent(cc.RigidBody2D);
    body.type = cc.ERigidBody2DType.Static;
    const a = node.addComponent(cc.BoxCollider2D);
    const b = node.addComponent(cc.BoxCollider2D);
    a.offset.set(-108, 0);
    b.offset.set(108, 0);
    for (const box of [a, b]) box.size.set(145, 44);
    for (const [key, title] of [['angleA', 'A 局部角'], ['angleB', 'B 局部角'], ['nodeAngle', '共用节点角']] as const) {
        ui.button(key, () => title + '   ' + angles[key] + '°', () => {
            angles[key] = (angles[key] + 15) % 360;
            refresh();
        });
    }
    ui.button('reset', '恢复初始设置', () => {
        Object.assign(angles, initial);
        refresh();
    });
    refresh();

    function scan (box: cc.BoxCollider2D) {
        const vertices = box.worldPoints;
        const x = vertices.reduce((sum, point) => sum + point.x, 0) / vertices.length + 18;
        const centerY = vertices.reduce((sum, point) => sum + point.y, 0) / vertices.length;
        const from = new cc.Vec2(x, centerY + 95);
        const to = new cc.Vec2(x, centerY - 95);
        const hit = physics.raycast(from, to, cc.ERaycast2DType.All).find((candidate) => candidate.collider === box);
        const edgeX = vertices[3].x - vertices[0].x;
        const edgeY = vertices[3].y - vertices[0].y;
        return { hit, from, to, worldAngle: Math.atan2(edgeY, edgeX) * 180 / Math.PI };
    }

    function refresh () {
        node.angle = angles.nodeAngle;
        a.angle = angles.angleA;
        b.angle = angles.angleB;
        a.apply();
        b.apply();
        physics.physicsWorld.syncSceneToPhysics();
        const scans = [scan(a), scan(b)];
        ui.result.string = 'A、B 共用一个节点和一个刚体。图中两条射线显示实际夹具命中位置和表面法线。';
        ui.detail.string = [a, b].map((box, index) => {
            const { hit, worldAngle } = scans[index];
            const surface = hit ? `射线命中 ${vectorText(hit.point)} · 法线 ${vectorText(hit.normal)}` : '该射线未命中';
            return `${index === 0 ? 'A' : 'B'}  局部 ${format(box.angle)}° · 世界 ${format(worldAngle)}° · ${surface}`;
        }).join('\n');
        ctx.begin();
        drawOutline(ctx, a, aColor);
        drawOutline(ctx, b, bColor);
        ctx.fillStyle = '#c9dcee';
        ctx.font = '12px system-ui';
        ctx.fillText('共用节点原点', 286, height - 157);
        ctx.circle(node.worldPosition.x, height - node.worldPosition.y, 4);
        ctx.fill();
        for (const [{ hit, from, to }, color, name] of [[scans[0], aColor, 'A'], [scans[1], bColor, 'B']] as const) {
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.5;
            const end = hit?.point.y ?? to.y;
            for (let y = from.y; y > end; y -= 10) {
                ctx.moveTo(from.x, height - y);
                ctx.lineTo(from.x, height - Math.max(y - 5, end));
            }
            ctx.stroke();
            ctx.fillStyle = color;
            ctx.fillText(name, from.x + 8, height - from.y + 4);
            if (hit) drawArrow(ctx, hit.point, hit.normal, 30, color);
        }
        ctx.end();
    }
}
