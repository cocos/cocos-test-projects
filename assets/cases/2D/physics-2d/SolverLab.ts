import * as cc from 'cc';
import { LabControls } from './LabControls';
import { LabGraphics } from './LabGraphics';

const duration = 90;
const wallX = 480;
const floorY = 40;
const blockHeight = 24;
const blockWidth = 76;

/** Run equal-length trials from fresh contacts so cached impulses belong to this trial only. */
export function createSolverLab (world: cc.Node, ui: LabControls, gfx: LabGraphics) {
    const physics = cc.PhysicsSystem2D.instance;
    const supports = physics.supportsSolverOption.bind(physics);
    const impl = physics.physicsWorld.impl;
    // Some native bindings have setters only. Fall back to the project's startup settings.
    const startup = cc.settings.querySettings<cc.IPhysics2DSolverOptions>('physics', 'physics2D');
    const original = {
        velocityIterations: physics.velocityIterations,
        positionIterations: physics.positionIterations,
        continuousCollision: supports('continuousCollision')
            ? impl.GetContinuousPhysics?.() ?? startup?.continuousCollision ?? true : undefined,
        warmStarting: supports('warmStarting')
            ? impl.GetWarmStarting?.() ?? startup?.warmStarting ?? true : undefined,
    };
    const options = { ...original };
    let trial: cc.Node;
    let ball: cc.RigidBody2D;
    let blocks: cc.Node[];
    let trail: number[];
    let frame = 0;

    function body (x: number, y: number, fixed: boolean) {
        const node = new cc.Node(fixed ? 'Support' : 'Sample');
        node.setPosition(x, y, 0);
        trial.addChild(node);
        const rigidBody = node.addComponent(cc.RigidBody2D);
        rigidBody.type = fixed ? cc.ERigidBody2DType.Static : cc.ERigidBody2DType.Dynamic;
        rigidBody.fixedRotation = true;
        return rigidBody;
    }

    function box (x: number, y: number, w: number, h: number, fixed = false) {
        const node = body(x, y, fixed).node;
        const collider = node.addComponent(cc.BoxCollider2D);
        collider.size.set(w, h);
        collider.apply();
        return node;
    }

    function run () {
        physics.configureSolver(options);
        if (trial) {
            trial.active = false;
            trial.destroy();
        }
        trial = new cc.Node('SolverTrial');
        world.addChild(trial);
        frame = 0;
        box(110, floorY - 8, 140, 16, true);
        // Start with 1 px overlap at each seam, so position correction is visible immediately.
        blocks = Array.from({ length: 10 }, (_, i) =>
            box(110, floorY + blockHeight / 2 + i * (blockHeight - 1), blockWidth, blockHeight));
        box(wallX, 180, 4, 126, true);
        ball = body(334, 180, false);
        ball.gravityScale = 0;
        const shape = ball.node.addComponent(cc.CircleCollider2D);
        shape.radius = 5;
        shape.apply();
        // 60 m/s at 32 px/m moves the ball from x=462 to x=494 across the wall in one step.
        ball.linearVelocity = new cc.Vec2(60, 0);
        trail = [ball.node.position.x];
    }

    function iteration (id: string, label: string, key: 'velocityIterations' | 'positionIterations') {
        const values = [1, 4, 10];
        ui.button(id, () => label + '    ' + options[key], () => {
            options[key] = values[(values.indexOf(options[key]) + 1) % values.length];
            run();
        });
    }

    function toggle (id: string, label: string, key: 'continuousCollision' | 'warmStarting') {
        const available = supports(key);
        ui.button(id, () => label + '    ' + (available ? options[key] ? '开' : '关' : '不支持'), () => {
            if (!available) return;
            options[key] = !options[key];
            run();
        });
    }

    iteration('velocity', '速度迭代', 'velocityIterations');
    iteration('position', '位置迭代', 'positionIterations');
    toggle('continuous', '连续碰撞', 'continuousCollision');
    toggle('warm', '热启动', 'warmStarting');
    ui.button('retry', '按当前参数重跑', run, true);
    ui.button('reset', '恢复初始设置', () => {
        Object.assign(options, original);
        run();
    });
    ui.update();
    run();

    function step () {
        if (frame >= duration) return;
        ++frame;
        if (frame <= 7) trail.push(ball.node.position.x);
        if (frame === 7) ball.linearVelocity = new cc.Vec2();
        if (frame === duration) trial.active = false;
    }

    function draw () {
        gfx.begin();
        gfx.fillStyle = '#122238';
        gfx.fillRect(0, 0, 300, 360);
        gfx.fillRect(308, 0, 332, 360);
        gfx.font = 'bold 17px sans-serif';
        gfx.fillStyle = '#d7e8fc';
        gfx.fillText('十层堆叠', 20, 34);
        gfx.fillText('高速小球与薄墙', 328, 34);
        gfx.fillStyle = '#587695';
        gfx.fillRect(40, 360 - floorY, 140, 16);
        gfx.fillRect(wallX - 2, 117, 4, 126);
        let top = floorY;
        let overlap = 0;
        blocks.forEach(({ position }, index) => {
            overlap += Math.max(0, top - (position.y - blockHeight / 2));
            top = position.y + blockHeight / 2;
            gfx.fillStyle = index % 2 ? '#50cfba' : '#328b90';
            gfx.fillRect(position.x - blockWidth / 2, 360 - top, blockWidth, blockHeight);
        });
        const height = (top - floorY).toFixed(1);
        gfx.font = '15px sans-serif';
        gfx.fillStyle = '#8ae9d2';
        gfx.fillText('堆高 / px', 183, 162);
        gfx.font = 'bold 23px sans-serif';
        gfx.fillText(height, 183, 195);
        gfx.font = '15px sans-serif';
        gfx.fillStyle = '#a9c2de';
        gfx.fillText('每步 32 px   ·   墙厚 4 px', 328, 74);
        gfx.fillText('浅色点记录前 7 步的球心', 328, 329);
        trail.forEach((x, i) => {
            gfx.fillStyle = i === trail.length - 1 ? '#ffb66c' : '#95afca';
            gfx.circle(x, 180, i === trail.length - 1 ? 5 : 2);
            gfx.fill();
        });
        const outcome = frame < 5 ? '飞行中' : ball.node.position.x > wallX ? '穿过薄墙' : '被薄墙拦住';
        gfx.fillStyle = '#ffb66c';
        gfx.font = 'bold 18px sans-serif';
        gfx.fillText(outcome, 328, 285);
        gfx.end();
        ui.result.string = `第 ${frame} / ${duration} 步    堆高 ${height} px    累计重叠 ${overlap.toFixed(1)} px    小球${outcome}`;
        ui.detail.string = '把两种迭代都调到 1 次，再切换热启动，比较第 90 步的堆高。热启动会复用上一步的冲量。\n'
            + '切换连续碰撞，检查薄墙能否拦住小球。当前后端不支持的开关会标为“不支持”。';
    }

    return { step, draw, dispose: () => physics.configureSolver(original) };
}
