import * as cc from 'cc';
import { backendName, LabControls } from './LabControls';
import { LabGraphics } from './LabGraphics';

const { ccclass } = cc._decorator;
// Creator also imports this script when previewing unrelated scenes on older engines.
const PhysicsComponent2D = (Reflect.get(cc, 'PhysicsComponent2D') as typeof cc.Component | undefined) ?? cc.Component;
const left = 64;
const right = 576;
const speed = 192; // world units per second
const cyan = '#59e2ce';
const amber = '#ffb766';

@ccclass('PhysicsFixedUpdate')
export class PhysicsFixedUpdate extends PhysicsComponent2D {
    private ui!: LabControls;
    private gfx!: LabGraphics;
    private ball!: cc.Node;
    private body?: cc.RigidBody2D;
    private readonly center = new cc.Vec2();
    private readonly velocity = new cc.Vec2();
    private readonly history: number[] = [];
    private restore?: () => void;
    private frames = 0;
    private steps = 0;
    private frameSteps = 0;
    private frameTime = 0;
    private stepDt = 0;
    private direction = 1;

    protected onLoad () {
        const ui = this.ui = new LabControls(this.node, '一帧里有几个物理步？', backendName(),
            '切换 30 / 120 Hz，再暂停物理。青球跟随渲染帧，橙球只在固定步中前进。');
        if (PhysicsComponent2D === cc.Component) {
            ui.result.string = '当前引擎没有 PhysicsComponent2D，请使用支持该接口的自定义引擎。';
            ui.detail.string = '在 Creator 中编译引擎后重新预览。此场景不会用手动步进模拟回调。';
            this.enabled = false;
            return;
        }

        this.gfx = new LabGraphics(ui.view.node);
        const ball = this.ball = new cc.Node('FixedBall');
        ball.setPosition(left, 188);
        this.node.scene.addChild(ball);
        if (cc.selector.id !== 'builtin') {
            this.body = ball.addComponent(cc.RigidBody2D);
            this.body.gravityScale = 0;
            this.body.fixedRotation = true;
        }
        const circle = ball.addComponent(cc.CircleCollider2D);
        circle.radius = 12;
        circle.apply();

        const physics = cc.PhysicsSystem2D.instance;
        ui.button('hz30', '30 Hz  ·  大步', () => this.setRate(30));
        ui.button('hz120', '120 Hz  ·  小步', () => this.setRate(120));
        ui.button('pause', () => physics.autoSimulation ? '暂停物理' : '继续物理', () => {
            physics.autoSimulation = !physics.autoSimulation;
        }, true);
        ui.button('reset', '重置到 30 Hz', () => this.reset());
    }

    protected onEnable () {
        if (PhysicsComponent2D === cc.Component) return;
        const p = cc.PhysicsSystem2D.instance;
        const { enable, autoSimulation, fixedTimeStep, maxSubSteps } = p;
        this.restore = () => {
            p.enable = enable;
            p.autoSimulation = autoSimulation;
            p.fixedTimeStep = fixedTimeStep;
            p.maxSubSteps = maxSubSteps;
            p.resetAccumulator();
        };
        p.enable = true;
        p.autoSimulation = true;
        p.maxSubSteps = 8;
        this.ball.active = true;
        this.reset();
        this.ui.update();
        // Both 2D and 3D emit AFTER_PHYSICS. Draw once after all systems write back their transforms.
        cc.director.on(cc.Director.EVENT_BEFORE_DRAW, this.draw, this);
    }

    private setRate (hz: number) {
        const p = cc.PhysicsSystem2D.instance;
        p.fixedTimeStep = 1 / hz;
        p.resetAccumulator();
        this.stepDt = 0;
        this.history.length = 0;
    }

    private reset () {
        this.setRate(30);
        this.frames = this.steps = this.frameSteps = this.frameTime = 0;
        this.direction = 1;
        this.ball.setPosition(left, 188);
        // A paused frame skips the usual scene-to-physics sync.
        if (this.body) {
            this.body.linearVelocity = this.velocity.set(0, 0);
            cc.PhysicsSystem2D.instance.physicsWorld.syncSceneToPhysics();
        }
    }

    protected update (dt: number) {
        this.frames++;
        this.frameTime += dt;
        this.frameSteps = 0;
    }

    protected fixedUpdate (dt: number) {
        this.steps++;
        this.frameSteps++;
        this.stepDt = dt;

        // During catch-up the node still holds the previous frame's position.
        const x = this.body ? this.body.getWorldCenter(this.center).x : this.ball.worldPosition.x;
        if (x >= right - 0.01) this.direction = -1;
        if (x <= left + 0.01) this.direction = 1;
        const vx = speed * this.direction;
        if (this.body) {
            this.body.linearVelocity = this.velocity.set(vx / cc.PHYSICS_2D_PTM_RATIO, 0);
        } else {
            // Builtin detects overlaps but does not integrate a rigid body's velocity.
            this.ball.setPosition(x + vx * dt, 188);
        }
    }

    private lane (y: number, x: number, color: string, label: string) {
        const g = this.gfx;
        g.fillStyle = '#365069';
        g.fillRect(left, y - 2, right - left, 4);
        g.fillStyle = color;
        g.fillText(label, 22, y - 30);
        g.circle(x, y, 12);
        g.fill();
    }

    private draw () {
        const physics = cc.PhysicsSystem2D.instance;
        const hz = Math.round(1 / physics.fixedTimeStep);
        const width = right - left;
        const frameX = right - Math.abs((this.frameTime * speed) % (2 * width) - width);
        const x = this.ball.worldPosition.x;
        const g = this.gfx;
        g.begin();
        g.fillStyle = '#162b40';
        g.fillRect(0, 0, 640, 360);
        g.font = 'bold 18px system-ui';
        this.lane(72, frameX, cyan, `update  ·  ${this.frames} 帧`);
        this.lane(172, x, amber, `fixedUpdate  ·  ${this.steps} 步`);

        this.history.push(this.frameSteps);
        if (this.history.length > 60) this.history.shift();
        g.fillStyle = '#a5bed8';
        g.font = '16px system-ui';
        g.fillText('最近 60 帧    每列一帧，柱高表示该帧的物理步数', 22, 234);
        for (let i = 0; i < this.history.length; ++i) {
            const count = this.history[i];
            const height = count ? 10 * count : 2;
            g.fillStyle = count ? amber : '#57718b';
            g.fillRect(22 + (60 - this.history.length + i) * 10, 338 - height, 7, height);
        }
        g.end();

        const state = physics.autoSimulation ? '运行中' : '已暂停';
        const dt = this.stepDt ? (this.stepDt * 1000).toFixed(3) + ' ms' : '等待回调';
        this.ui.result.string = `${hz} Hz  ·  ${state}     渲染 ${this.frames} 帧     物理 ${this.steps} 步     本帧 ${this.frameSteps} 步     dt = ${dt}`;
        const motion = this.body ? 'Box2D 每步设置刚体速度，帧末读取位置。' : 'Builtin 无刚体求解，橙球每步按速度 × dt 移动节点。';
        this.ui.detail.string = `橙球 X = ${x.toFixed(1)}    ${motion}\n灰点表示该帧没有执行物理步。切换频率会清空图表，累计计数保留。每帧最多追赶 8 步。`;
    }

    protected onDisable () {
        cc.director.off(cc.Director.EVENT_BEFORE_DRAW, this.draw, this);
        if (cc.isValid(this.ball, true)) this.ball.active = false;
        this.restore?.();
        this.restore = undefined;
    }

    protected onDestroy () {
        if (cc.isValid(this.ball, true)) this.ball.destroy();
    }
}
