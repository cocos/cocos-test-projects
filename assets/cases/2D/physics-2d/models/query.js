const probes = {
    circle: { type: 'circle', radius: 16 },
    box: { type: 'box', size: { width: 26, height: 40 } },
    capsule: { type: 'capsule', radius: 14, height: 52 },
};
const actorStart = { x: 536, y: 245 };
const actorRadius = 18;
const actorHeight = 72;

function renderShape (ctx, view, name, x, y, color, opacity) {
    const positionY = view.height - y;
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (name === 'circle') {
        ctx.arc(x, positionY, probes.circle.radius, 0, Math.PI * 2);
    } else if (name === 'capsule') {
        ctx.roundRect(x - probes.capsule.radius, positionY - probes.capsule.height / 2,
            probes.capsule.radius * 2, probes.capsule.height, probes.capsule.radius);
    } else if (name === 'actor-capsule') {
        ctx.roundRect(x - actorRadius, positionY - actorHeight / 2, actorRadius * 2, actorHeight, actorRadius);
    } else {
        const { width, height } = name === 'actor-box' ? { width: actorRadius * 2, height: actorHeight } : probes.box.size;
        ctx.rect(x - width / 2, positionY - height / 2, width, height);
    }
    ctx.globalAlpha = opacity;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();
    ctx.restore();
}

export function createQueryLab (cc, scene) {
    const physics = cc.PhysicsSystem2D.instance;
    const backend = physics.supportsShapeCast ? 'v3' : 'v2';
    const pathStart = new cc.Vec2(70, 92);
    const pathEnd = new cc.Vec2(490, 92);
    const addBox = (name, x, y, width, height) => {
        const node = new cc.Node(name);
        node.setPosition(x, y, 0);
        scene.addChild(node);
        const shape = node.addComponent(cc.BoxCollider2D);
        shape.size.set(width, height);
        shape.apply();
        return shape;
    };
    const obstacle = addBox('偏离中心线的障碍', 270, 124, 80, 36);
    const floor = addBox('地面', 320, 35, 580, 28);
    let actor;
    let sweep;

    function clear () {
        sweep = undefined;
        if (actor) {
            actor.node.active = false;
            actor.node.destroy();
            actor = undefined;
        }
    }

    function cast (shape) {
        clear();
        const hits = shape === 'ray' ? physics.raycast(pathStart, pathEnd) : physics.shapeCast(probes[shape], pathStart, pathEnd);
        const hit = hits[0];
        sweep = { shape, hit };
        return hit;
    }

    function drop (landed) {
        clear();
        const node = new cc.Node(backend === 'v3' ? '动态胶囊' : '动态箱形');
        node.setPosition(actorStart.x, actorStart.y, 0);
        scene.addChild(node);
        actor = node.addComponent(cc.RigidBody2D);
        actor.fixedRotation = true;
        actor.enabledContactListener = true;
        const collider = node.addComponent(backend === 'v3' ? cc.CapsuleCollider2D : cc.BoxCollider2D);
        if (backend === 'v3') {
            collider.radius = actorRadius;
            collider.height = actorHeight;
        } else {
            collider.size.set(actorRadius * 2, actorHeight);
        }
        collider.apply();
        collider.on(cc.Contact2DType.BEGIN_CONTACT, (_self, other) => {
            if (other === floor) landed();
        });
        return node;
    }

    function draw (ctx, view, selected) {
        for (const [collider, color] of [[obstacle, '#c77951'], [floor, '#516e89']]) {
            const bounds = collider.worldAABB;
            ctx.fillStyle = color;
            ctx.fillRect(bounds.x, view.height - bounds.yMax, bounds.width, bounds.height);
        }

        ctx.strokeStyle = '#8ea9c2';
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(pathStart.x, view.height - pathStart.y);
        ctx.lineTo(pathEnd.x, view.height - pathEnd.y);
        ctx.stroke();
        ctx.setLineDash([]);

        const shape = sweep?.shape ?? selected;
        if (shape !== 'ray') renderShape(ctx, view, shape, pathStart.x, pathStart.y, '#7bcfc3', 0.18);
        if (sweep) {
            const { hit } = sweep;
            const fraction = hit?.fraction ?? 1;
            const endX = pathStart.x + (pathEnd.x - pathStart.x) * fraction;
            ctx.strokeStyle = hit ? '#f6c575' : '#86e6d3';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(pathStart.x, view.height - pathStart.y);
            ctx.lineTo(endX, view.height - pathEnd.y);
            ctx.stroke();
            if (shape !== 'ray') renderShape(ctx, view, shape, endX, pathEnd.y, ctx.strokeStyle, 0.16);
            if (hit) {
                const { point, normal } = hit;
                ctx.fillStyle = '#f6c575';
                ctx.beginPath();
                ctx.arc(point.x, view.height - point.y, 3.5, 0, Math.PI * 2);
                ctx.fill();
                ctx.beginPath();
                ctx.moveTo(point.x, view.height - point.y);
                ctx.lineTo(point.x + normal.x * 22, view.height - point.y - normal.y * 22);
                ctx.stroke();
            }
        }
        if (actor) {
            const { x, y } = actor.node.worldPosition;
            renderShape(ctx, view, backend === 'v3' ? 'actor-capsule' : 'actor-box', x, y, '#a3aaff', 0.38);
        }
    }

    return { clear, cast, drop, draw, get actor () { return actor; } };
}
