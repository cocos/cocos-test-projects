import * as cc from 'cc';
import { LabControls } from './LabControls';
import { LabGraphics } from './LabGraphics';
import { LabWorker, trajectoryBoxes } from './LabWorker';
import {
    createBoxAngleLab, createCargoCourse, createIntersectionLab, createProbeCourse, createQueryLab,
    createScenario, drawScenario, type Reading, type Trial,
} from './models/index.js';

const { ccclass, property } = cc._decorator;
const size = { width: 640, height: 360 };
const dt = 1 / 60;

const cases = {
    cargo: ['货运站', '发车后观察传送带与过载开闸。将阈值调为 0 后，试试手动开闸。'],
    probe: ['狭道救援', '先试直行。再点选航点 1、2、3，每次选好后驶向目标，带回信标。'],
    query: ['射线、扫掠与胶囊', '沿虚线投射，比较中心线和有宽度的探头。落下动态物体可观察首次接触。'],
    materials: ['弹性、摩擦与求解', '左侧是对照组。调整右侧的参数后运行，比较反弹高度和滑行距离。'],
    joints: ['六种关节', '改变马达方向或弹簧频率，观察铰链、滑块和悬挂系统。'],
    filters: ['传感器与碰撞分组', '切换检测区与分组，比较穿越检测区、碰到闸门及直接通过的结果。'],
    compound: ['复合刚体与换绑', '翼板和圆形部件都属于 A。开启换绑后，观察部件数量与质量如何转移到 B。'],
    surface: ['表面材质与撞击', '比较三种摩擦混合规则。提高撞击阈值，观察事件数和水平位移。'],
    break: ['关节断裂与修复', '右侧保持 80 N。左侧断裂后，可重新启用原关节并关闭阈值。'],
    worker: ['Worker 轨迹预测', '用同一份快照在主线程和独立 Worker 中各预测 64 次，比较轨迹及首次接触。'],
    intersections: ['轮廓交点与切线', '点按或拖动画布移动 B。蓝色和橙色箭头分别标出两个轮廓在交点处的切线。'],
    'box-angles': ['同节点双盒角度', '分别调 A、B 的局部角，比较各自的射线命中点。旋转共用节点可同时改变两盒姿态。'],
};
type CaseId = keyof typeof cases;

function defaults (id: CaseId) {
    return {
        power: 3, beltSpeed: id === 'cargo' ? 2.5 : 2, breakForce: id === 'cargo' ? 16 : 4,
        rollingResistance: 0, guided: false, shape: id === 'query' ? 'ray' : 'box', assist: true,
        restitution: 0.85, friction: 0.85, threshold: 1, substeps: 4, frequency: 4, direction: 1,
        blocked: true, sensor: true, transferShape: true, axisLock: '', frictionMix: 'Default', hitThreshold: 2,
        preset: 'cross', angleA: -25, angleB: 35, nodeAngle: 0, angle: 42, speed: 275,
    };
}

@ccclass('PhysicsLab')
export class PhysicsLab extends cc.Component {
    @property({ visible: false })
    caseId: CaseId = 'cargo';

    state: Reading = { text: '' };
    private ui!: LabControls;
    private gfx!: LabGraphics;
    private options = defaults('cargo');
    private world?: cc.Node;
    private restore?: () => void;
    private cargo?: ReturnType<typeof createCargoCourse>;
    private probe?: ReturnType<typeof createProbeCourse>;
    private query?: ReturnType<typeof createQueryLab>;
    private intersections?: ReturnType<typeof createIntersectionLab>;
    private angles?: ReturnType<typeof createBoxAngleLab>;
    private trial?: Trial;
    private worker?: LabWorker;
    private sequence = 0;
    private points?: Float32Array;
    private stepIndex = 0;
    private remaining = 0;
    private elapsed = 0;
    private repair?: cc.Node;

    protected start () {
        const p = cc.PhysicsSystem2D.instance;
        const id = this.caseId;
        const builtin = p.supportsColliderIntersections;
        const v3 = p.supportsShapeCast;
        const backend = builtin ? 'Builtin' : v3 ? 'Box2D v3' : 'Box2D v2';
        const [title, hint] = cases[id];
        const needs = id === 'intersections' ? (builtin ? '' : 'Builtin')
            : ['surface', 'break', 'worker'].includes(id) ? (v3 ? '' : 'Box2D v3')
            : builtin ? 'Box2D v2 或 v3' : '';
        this.ui = new LabControls(this.node, title, backend, needs ? '当前构建未启用此实验所需的后端。' : hint);
        if (needs) {
            this.show({ text: '请在项目设置 → 功能裁剪 → 2D 物理系统中选择 ' + needs + '，再重新预览或构建。' });
            return;
        }

        this.gfx = new LabGraphics(this.ui.view.node);
        if (id !== 'worker') this.preparePhysics(p);
        this.controls(v3);
        this.reset();
    }

    private preparePhysics (p: cc.PhysicsSystem2D) {
        const auto = p.autoSimulation;
        const gravity = p.gravity.clone();
        const masks = [1, 2, 4, 8].map(group => [group, p.collisionMatrix[group]]);
        const startup = cc.settings.querySettings<cc.IPhysics2DSolverOptions>('physics', 'physics2D');
        p.autoSimulation = false;
        this.restore = () => {
            p.autoSimulation = auto;
            p.gravity = gravity;
            for (const [group, mask] of masks) p.collisionMatrix[group] = mask;
            if (p.supportsShapeCast) {
                if (this.caseId === 'materials') p.configureSolver({
                    restitutionThreshold: startup?.restitutionThreshold ?? 1,
                    solverSubStepCount: startup?.solverSubStepCount ?? 4,
                });
                if (this.caseId === 'cargo' || this.caseId === 'surface') {
                    p.configureSolver({ hitEventThreshold: startup?.hitEventThreshold ?? 1 });
                }
            }
        };
    }

    private controls (v3: boolean) {
        const button = this.ui.button.bind(this.ui);
        const choice = <K extends keyof typeof this.options>(
            name: string, title: string, key: K, values: typeof this.options[K][], labels?: string[],
        ) => {
            const index = () => values.indexOf(this.options[key]);
            button(name, () => title + '   ' + (labels?.[index()] ?? String(this.options[key])), () => {
                this.options[key] = values[(index() + 1) % values.length];
                this.rebuild();
            });
        };
        const toggle = (id: string, title: string, key: 'assist' | 'guided' | 'sensor' | 'blocked' | 'transferShape') =>
            choice(id, title, key, [true, false], ['开', '关']);
        const run = (title: string) => button('run', title, () => this.rebuild(true), true);
        switch (this.caseId) {
        case 'cargo':
            button('launch', '发车 / 补推', () => this.cargo!.launch(this.options.power), true);
            button('release', '手动开闸', () => this.cargo!.releaseGate());
            choice('power', '发车力度', 'power', [3, 4, 5, 1, 2]);
            choice('belt', '带速 m/s', 'beltSpeed', [2.5, 4, 0, -2]);
            choice('limit', '开闸阈值 N', 'breakForce', [16, 0, 400]);
            if (v3) {
                choice('rolling', '滚动阻力', 'rollingResistance', [0, 0.2, 1]);
                toggle('guide', '锁定 Y 导向', 'guided');
            }
            break;
        case 'probe':
            button('move', '驶向目标', () => this.probe!.action('move'), true);
            button('scan', '扫描路线', () => this.probe!.action('scan'));
            if (v3) {
                toggle('assist', '扫掠辅助停车', 'assist');
                choice('shape', '艇体', 'shape', ['box', 'capsule', 'circle'], ['盒形', '胶囊', '圆形']);
            }
            break;
        case 'query':
            button('cast', '沿路径投射', () => this.cast(), true);
            if (v3) choice('shape', '形状', 'shape', ['ray', 'circle', 'box', 'capsule'], ['射线', '圆形', '盒形', '胶囊']);
            button('drop', v3 ? '落下胶囊' : '落下盒子', () => this.drop());
            break;
        case 'materials':
            run('对比下落和滑动');
            choice('restitution', '右侧弹性', 'restitution', [0.85, 0.3, 0, 1]);
            choice('friction', '右侧摩擦', 'friction', [0.85, 0.05, 0, 1]);
            if (v3) {
                choice('threshold', '反弹阈值 m/s', 'threshold', [1, 12, 0, 5]);
                choice('substeps', '求解子步', 'substeps', [4, 1, 2, 8]);
            }
            break;
        case 'joints':
            run('驱动关节');
            choice('direction', '马达方向', 'direction', [1, -1], ['正向', '反向']);
            choice('frequency', '弹簧频率 Hz', 'frequency', [4, 8, 1, 12]);
            break;
        case 'filters':
            run('发射刚体');
            toggle('blocked', '闸门碰撞', 'blocked');
            toggle('sensor', 'Sensor', 'sensor');
            break;
        case 'compound':
            run('推动复合刚体');
            toggle('transfer', '运行时换绑', 'transferShape');
            if (v3) choice('axis', '世界轴锁', 'axisLock', ['', 'x', 'y'], ['关闭', 'X', 'Y']);
            break;
        case 'surface':
            run('落到传送带上');
            choice('mix', '摩擦混合', 'frictionMix', ['Default', 'Minimum', 'Maximum'], ['默认', '最小', '最大']);
            choice('speed', '带速 m/s', 'beltSpeed', [2, -2, 0, 4]);
            choice('hit', '撞击阈值 m/s', 'hitThreshold', [2, 20, 0]);
            break;
        case 'break':
            run('测试悬挂负载');
            choice('limit', '左侧初始阈值 N', 'breakForce', [4, 0, 40]);
            this.repair = button('repair', '修复并关闭阈值', () => {
                this.trial!.repair!();
                this.repair!.active = false;
                this.remaining = this.trial!.steps;
                this.state.finished = false;
            });
            break;
        case 'worker':
            button('run', '预测并比较轨迹', () => { void this.predict(); }, true);
            choice('angle', '发射角度 °', 'angle', [42, 62, 20, 35]);
            choice('speed', '初速', 'speed', [275, 340, 170]);
            break;
        case 'intersections':
            choice('preset', '轮廓', 'preset', ['cross', 'contained', 'edge', 'tangent', 'coincident', 'polygon'],
                ['交叉盒子', '完全包含', '共边', '相切', '圆周重合', '凹多边形']);
            break;
        case 'box-angles':
            for (const [key, title] of [['angleA', 'A 局部角'], ['angleB', 'B 局部角'], ['nodeAngle', '共用节点角']] as const) {
                button(key, () => title + '   ' + this.options[key] + '°', () => {
                    this.options[key] = (this.options[key] + 15) % 360;
                    this.angles!.setAngles(this.options);
                    this.sync();
                    this.refresh();
                });
            }
            break;
        }
        if (this.caseId === 'probe' || this.caseId === 'intersections') {
            const canvas = this.ui.view;
            const aim = (e: cc.EventTouch) => {
                const at = e.getUILocation();
                const point = canvas.convertToNodeSpaceAR(new cc.Vec3(at.x, at.y, 0));
                if (this.probe) this.probe.action('aim', point);
                if (this.intersections) this.intersections.moveB(point.x, point.y);
                this.refresh();
            };
            canvas.node.on(cc.Node.EventType.TOUCH_START, aim);
            canvas.node.on(cc.Node.EventType.TOUCH_MOVE, aim);
        }
        button('reset', '恢复初始设置', () => this.reset());
    }

    private reset () {
        this.options = defaults(this.caseId);
        this.ui.update();
        this.rebuild();
    }

    private rebuild (run = false) {
        this.sequence++;
        this.remaining = this.stepIndex = this.elapsed = 0;
        this.points = undefined;
        if (this.repair) this.repair.active = false;
        if (this.caseId === 'worker') {
            this.show({ text: '点击预测，在独立世界比较 Worker 与主线程的结果。' });
            this.draw();
            return;
        }
        if (this.world) {
            this.world.active = false;
            this.world.destroy();
        }
        // Physics uses absolute world coordinates; the Canvas only displays the result.
        const root = this.world = new cc.Node('Simulation');
        this.node.scene.addChild(root);
        const p = cc.PhysicsSystem2D.instance;
        p.gravity = new cc.Vec2(0, -320);
        p.collisionMatrix[1] = -1;
        switch (this.caseId) {
        case 'cargo': this.cargo = createCargoCourse(cc, root, this.options); break;
        case 'probe': this.probe = createProbeCourse(cc, root, this.options); break;
        case 'intersections': this.intersections = createIntersectionLab(cc, root, this.options.preset); break;
        case 'box-angles': this.angles = createBoxAngleLab(cc, root, this.options); break;
        case 'query':
            this.query = createQueryLab(cc, root);
            this.show({ text: '点击投射查看路径上最先命中的碰撞体和法线。' });
            break;
        default:
            this.trial = createScenario(cc, root, this.caseId, this.options);
            this.remaining = run ? this.trial.steps : 0;
        }
        this.sync();
        this.refresh();
    }

    private sync () {
        cc.PhysicsSystem2D.instance.physicsWorld.syncSceneToPhysics();
    }

    protected update (delta: number) {
        if (!this.cargo && !this.probe && !this.remaining) return;
        // Step at most once per rendered frame, even when catching up after a pause.
        this.elapsed = Math.min(this.elapsed + delta, 2 * dt);
        if (this.elapsed < dt) return;
        this.elapsed -= dt;
        const p = cc.PhysicsSystem2D.instance;
        this.sync();
        p.step(dt);
        p.physicsWorld.syncPhysicsToScene();
        this.cargo?.tick(dt);
        this.probe?.tick(dt);
        if (this.remaining) {
            this.trial?.advance?.(this.stepIndex);
            ++this.stepIndex;
            --this.remaining;
        }
        this.refresh();
    }

    private refresh () {
        const result = this.cargo?.update() ?? this.probe?.snapshot() ?? this.intersections?.snapshot()
            ?? this.angles?.snapshot() ?? this.trial?.update();
        if (result) {
            result.finished = this.remaining === 0 && this.stepIndex > 0;
            if (this.repair) this.repair.active = Boolean(result.finished) && result.weakEnabled === 'false';
            this.show(result);
        }
        this.draw();
    }

    private show (result: Reading) {
        this.state = result;
        this.ui.result.string = result.text;
        this.ui.detail.string = result.readout ?? '';
    }

    private cast () {
        this.remaining = 0;
        const hit = this.query!.cast(this.options.shape);
        this.show({
            text: hit ? `命中 ${hit.collider.node.name} · 路程 ${(hit.fraction * 100).toFixed(1)}% · 法线 (${hit.normal.x.toFixed(2)}, ${hit.normal.y.toFixed(2)})`
                : '未命中。中心路径上没有障碍。',
            hit: !!hit,
        });
        this.draw();
    }

    private drop () {
        this.remaining = 150;
        this.show({ text: '下落中…' });
        this.query!.drop(() => this.show({ landed: true, text: '落地 · 收到 BEGIN_CONTACT 接触事件' }));
    }

    private async predict () {
        if (this.state.running) return;
        const id = ++this.sequence;
        this.show({ text: '正在比较轨迹…', running: true });
        try {
            const worker = this.worker ??= new LabWorker();
            const r = await worker.run(this.options.angle, this.options.speed);
            if (id !== this.sequence) return;
            this.points = r.points;
            this.show({
                text: `轨迹${r.equal ? '一致' : '不一致'} · 首次接触第 ${r.firstContactStep ?? '—'} 步 · 主线程 ${r.mainMs.toFixed(1)} ms · Worker ${r.workerMs.toFixed(1)} ms`,
                equal: r.equal, backend: r.backend, firstContactStep: r.firstContactStep,
            });
            this.draw();
        } catch (error) {
            if (id === this.sequence) this.show({ text: String(error) });
        }
    }

    private draw () {
        const g = this.gfx;
        g.begin();
        g.fillStyle = '#142236';
        g.fillRect(0, 0, size.width, size.height);
        g.strokeStyle = '#20324a';
        g.beginPath();
        for (let x = 20; x < size.width; x += 20) { g.moveTo(x, 0); g.lineTo(x, size.height); }
        for (let y = 20; y < size.height; y += 20) { g.moveTo(0, y); g.lineTo(size.width, y); }
        g.stroke();
        const model = this.cargo ?? this.probe ?? this.intersections ?? this.angles;
        if (model) model.draw(g, size);
        else if (this.query) this.query.draw(g, size, this.options.shape);
        else if (this.trial) drawScenario(g, size, this.trial);
        else this.drawTrajectory(g);
        g.end();
    }

    private drawTrajectory (g: LabGraphics) {
        for (const box of trajectoryBoxes) {
            g.save();
            g.translate(box.x, size.height - box.y);
            g.rotate(-(box.angle ?? 0) * Math.PI / 180);
            g.fillStyle = '#526e89';
            g.fillRect(-box.width / 2, -box.height / 2, box.width, box.height);
            g.restore();
        }
        if (!this.points) return;
        g.strokeStyle = '#88f0d7';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(this.points[0], size.height - this.points[1]);
        for (let i = 2; i < this.points.length; i += 2) g.lineTo(this.points[i], size.height - this.points[i + 1]);
        g.stroke();
    }

    protected onDestroy () {
        this.sequence++;
        this.worker?.destroy();
        this.world?.destroy();
        this.restore?.();
    }
}
