import * as cc from 'cc';
import { backendName, LabControls } from './LabControls';
import { LabGraphics } from './LabGraphics';
import { createBindingLab } from './BindingLab';
import { createSolverLab } from './SolverLab';
import { CourseLab, type CourseId } from './CourseLab';
import { createBoxAngleLab, createIntersectionLab } from './GeometryLab';

const { ccclass, property } = cc._decorator;
const cases = {
    intersections: ['轮廓交点与切线', '点按或拖动轮廓 B。蓝色和橙色箭头分别标出两个轮廓在交点处的切线。'],
    'box-angles': ['同节点双盒角度', '分别调 A、B 的局部角，比较各自的射线命中点。旋转共用节点可同时改变两盒姿态。'],
    compound: ['复合刚体与换绑', '把圆形部件从 A 移到 B，观察它跟随哪个车身，比较两边的部件数和质量。'],
    solver: ['求解器参数', '每次调整都会重新投放物体。观察堆叠挤压和高速球通过薄墙的情况。'],
    scale: ['跨节点绑定与缩放', '将 A 横向放大，再对中间盒子调用 apply()，最后解除绑定。比较三次操作后的形状和质量。'],
    legacy: ['默认绑定与缩放', '三个盒子都没有指定刚体。将节点横向放大，观察三个探测点与总质量。'],
};
type CaseId = keyof typeof cases;

function isBaseCase (id: CaseId | CourseId): id is CaseId {
    return Object.prototype.hasOwnProperty.call(cases, id);
}

const dt = 1 / 60;

@ccclass('PhysicsLab')
export class PhysicsLab extends cc.Component {
    @property({ visible: false })
    caseId: CaseId | CourseId = 'compound';

    private course?: CourseLab;
    get state () { return this.course?.state; }

    private simulation?: { step(): void; draw(): void; dispose(): void };
    private restore?: () => void;
    private elapsed = 0;
    private world?: cc.Node;

    protected start () {
        const p = cc.PhysicsSystem2D.instance;
        const id = this.caseId;
        const builtin = p.supportsColliderIntersections;
        // The v3 compound experiment also exercises translation locks.
        if (!isBaseCase(id) || (id === 'compound' && p.supportsShapeCast)) {
            this.course = new CourseLab(this.node, id);
            this.course.start();
            return;
        }
        const [title, hint] = cases[id];
        const needs = id === 'intersections' ? (builtin ? '' : 'Builtin')
            : id === 'box-angles' ? (builtin ? 'Box2D v2 或 v3' : '')
            : (builtin || p.supportsShapeCast ? 'Box2D v2' : '');
        const ui = new LabControls(this.node, title, backendName(), needs ? '请切换本实验所需的物理后端。' : hint);
        if (needs) {
            ui.result.string = '在项目设置 → 功能裁剪 → 2D 物理系统中选择 ' + needs + '，然后重新预览。';
            return;
        }

        // Measurements are in world units. The Canvas only displays the result.
        const world = this.world = new cc.Node('Simulation');
        this.node.scene.addChild(world);
        const gfx = new LabGraphics(ui.view.node);
        if (id === 'intersections') {
            createIntersectionLab(world, ui, gfx);
        } else if (id === 'box-angles') {
            createBoxAngleLab(world, ui, gfx);
        } else {
            const auto = p.autoSimulation;
            const gravity = p.gravity.clone();
            this.restore = () => {
                p.gravity = gravity;
                p.autoSimulation = auto;
            };
            p.autoSimulation = false;
            p.gravity = new cc.Vec2(0, -320);
            this.simulation = id === 'solver' ? createSolverLab(world, ui, gfx) : createBindingLab(id, world, ui, gfx);
        }
        ui.update();
    }

    protected update (delta: number) {
        if (this.course) return this.course.update(delta);
        if (!this.simulation) return;
        const p = cc.PhysicsSystem2D.instance;
        this.elapsed += Math.min(delta, dt * 5);
        // Scale flags belong to the render frame, even when no fixed step is due.
        p.physicsWorld.syncSceneToPhysics();
        while (this.elapsed >= dt) {
            p.step(dt);
            p.physicsWorld.syncPhysicsToScene();
            this.simulation.step();
            this.elapsed -= dt;
        }
        this.simulation.draw();
    }

    protected onDestroy () {
        this.course?.dispose();
        this.simulation?.dispose();
        this.restore?.();
        if (cc.isValid(this.world, true)) this.world!.destroy();
    }
}
