import { Camera, Canvas, CanvasSpace, director, EventTouch, input, Input, MeshRenderer, Node, Touch, UITransform, Vec2, Vec3 } from 'cc';
// @ts-ignore Provided by the automation-framework extension.
import { runScene, testCase, testClass, waitForFrames } from 'db://automation-framework/runtime/test-framework.mjs';
import { screenshot_custom } from '../common/utils';
import { WorldPanelQA } from '../../../cases/ui/26.world-ui/WorldPanelQA';
import { WorldControlsQA } from '../../../cases/ui/26.world-ui/WorldControlsQA';
import { WorldRefreshQA } from '../../../cases/ui/26.world-ui/WorldRefreshQA';
import { WorldCamerasQA } from '../../../cases/ui/26.world-ui/WorldCamerasQA';
import { CanvasBoundsQA } from '../../../cases/ui/26.world-ui/CanvasBoundsQA';
import { GlassDeckViewQA } from '../../../cases/ui/26.world-ui/GlassDeckViewQA';
import { WorldDepthQA } from '../../../cases/ui/26.world-ui/WorldDepthQA';
import { WorldLayoutQA } from '../../../cases/ui/26.world-ui/WorldLayoutQA';
import { WorldScrollQA } from '../../../cases/ui/26.world-ui/WorldScrollQA';
import { WorldMaskQA } from '../../../cases/ui/26.world-ui/WorldMaskQA';
import { WorldDynamicQA } from '../../../cases/ui/26.world-ui/WorldDynamicQA';

function check (condition: boolean, message: string): void {
    if (!condition) throw new Error(director.getScene()!.name + ': ' + message);
}

// Read the material actually selected for the panel. A config label cannot prove which code ran.
function backend (): string {
    const canvases = director.getScene()!.getComponentsInChildren(Canvas);
    const materials = canvases.filter(c => c.space === CanvasSpace.WORLD).map(c => c.node.getChildByName('World UI surface')
        ?.getComponent(MeshRenderer)?.getSharedMaterial(0)?.effectAsset?.name);
    check(materials.length > 0, 'missing world Canvas');
    if (materials.every(name => name === 'builtin-unlit')) return 'direct';
    if (materials.every(name => name === 'for2d/builtin-world-ui-surface')) return 'rt';
    throw new Error('Unexpected world UI materials: ' + materials.join(', '));
}

async function shot (step: string): Promise<void> {
    await screenshot_custom(5, director.getScene()!.name + '-' + backend() + '-' + step);
    // Capture temporarily redirects cameras to a RenderTexture. Restore their screen viewports.
    await waitForFrames(2);
}

function camera (name = 'Main Camera'): Camera {
    return director.getScene()!.getChildByName(name)!.getComponent(Camera)!;
}

function project (node: Node, x = 0, y = 0, eye = camera()): Vec3 {
    const position = node.getComponent(UITransform)!.convertToWorldSpaceAR(new Vec3(x, y, 0));
    return eye.worldToScreen(position);
}

// Drive the real input dispatcher, not a preselected button. The engine must pick
// the camera, hit the projected rectangle and apply the Canvas and Mask clips.
async function gesture (points: Vec3[], eye = camera()): Promise<void> {
    const touch = new Touch(points[0].x, points[0].y, 7);
    const send = (type: Input.EventType): void => {
        const active = type === Input.EventType.TOUCH_END ? [] : [touch];
        const event = new EventTouch([touch], false, type, active);
        event.windowId = eye.camera.systemWindowId;
        (input as unknown as { _dispatchEventTouch(e: EventTouch): void })._dispatchEventTouch(event);
    };
    send(Input.EventType.TOUCH_START);
    try {
        await waitForFrames(1);
        for (let i = 1; i < points.length; ++i) {
            touch.setTouchInfo(7, points[i].x, points[i].y);
            send(Input.EventType.TOUCH_MOVE);
            await waitForFrames(1);
        }
    } finally {
        send(Input.EventType.TOUCH_END);
    }
    await waitForFrames(3);
}

function tap (node: Node, x = 0, y = 0, eye = camera()): Promise<void> {
    return gesture([project(node, x, y, eye)], eye);
}

@runScene('WorldPanel')
@testClass('WorldPanelTest')
export class WorldPanelTest {
    @testCase
    async click () {
        await shot('initial');
        const demo = director.getScene()!.getComponentInChildren(WorldPanelQA)!;
        await tap(demo.action.node);
        check(demo.countLabel.string === '点击次数  1', 'one tap must count once');
        await shot('clicked');
    }
}

@runScene('WorldControls')
@testClass('WorldControlsTest')
export class WorldControlsTest {
    @testCase
    async localDrag () {
        await shot('center');
        const demo = director.getScene()!.getComponentInChildren(WorldControlsQA)!;
        // Interior samples catch conversion errors that the handle's endpoint clamp can hide.
        for (const x of [-120, -240, 0, 120, 240]) {
            await gesture([project(demo.handle), project(demo.track.node, x)]);
            check(Math.abs(demo.handle.position.x - x) < 1, 'incorrect local X at ' + x);
            if (Math.abs(x) === 240) await shot(x < 0 ? 'far' : 'near');
        }
    }
}

@runScene('WorldRefresh')
@testClass('WorldRefreshTest')
export class WorldRefreshTest {
    @testCase
    async automaticAndExplicitRefresh () {
        await shot('initial');
        const demo = director.getScene()!.getComponentInChildren(WorldRefreshQA)!;
        await tap(demo.change.node);
        check(demo.counts.every(label => label.string === '01'), 'text missed a panel');
        await shot('text');
        // Do not touch B's UI between samples. Only Direct sees its in-place upload immediately.
        await tap(demo.upload.node);
        await shot('upload');
        await tap(demo.refresh.node);
        await shot('refresh');
    }
}

@runScene('WorldCameras')
@testClass('WorldCamerasTest')
export class WorldCamerasTest {
    @testCase
    async splitView () {
        await shot('initial');
        const demo = director.getScene()!.getComponentInChildren(WorldCamerasQA)!;
        await tap(demo.target.node);
        check(demo.count.string === '01', 'left viewport missed the shared panel');
        await shot('left');
        await tap(demo.target.node, 0, 0, camera('Side Camera'));
        check(demo.count.string === '02', 'right viewport missed the shared panel');
        await shot('right');
    }
}

@runScene('CanvasBounds')
@testClass('CanvasBoundsTest')
export class CanvasBoundsTest {
    @testCase
    async rootClip () {
        await shot('clipped');
        const demo = director.getScene()!.getComponentInChildren(CanvasBoundsQA)!;
        const before = demo.readout.string;
        await tap(demo.outside.node);
        check(demo.readout.string === before, 'hit outside the Canvas');
        await tap(demo.resize.node);
        check(demo.panel.getComponent(UITransform)!.width === 640, 'root did not expand');
        await tap(demo.outside.node);
        check(demo.readout.string === '已命中绿色按钮', 'button missed after expansion');
        await shot('expanded');
    }
}

@runScene('WorldPanelComparison')
@testClass('WorldPanelComparisonTest')
export class WorldPanelComparisonTest {
    @testCase
    async sampleAtTwoDistances () {
        const scene = director.getScene()!;
        const far = scene.getChildByName('Far')!;
        const near = scene.getChildByName('Near')!;
        await shot('distance');
        const span = (node: Node): number => project(node, 72).x - project(node, -72).x;
        check(span(near) > span(far), 'expected the near sample to occupy more pixels');
    }
}

@runScene('HarborGlass')
@testClass('HarborGlassTest')
export class HarborGlassTest {
    @testCase
    async transparency () {
        await shot('front');
        const demo = director.getScene()!.getComponentInChildren(GlassDeckViewQA)!;
        await tap(demo.viewButton!);
        check(Vec3.equals(demo.cameraNode!.worldPosition, demo.sideView!.worldPosition), 'side view was not applied');
        await shot('side');
    }
}

@runScene('WorldDepth')
@testClass('WorldDepthTest')
export class WorldDepthTest {
    @testCase
    async depthTest () {
        await shot('behind');
        const demo = director.getScene()!.getComponentInChildren(WorldDepthQA)!;
        await tap(demo.button.node);
        check(Math.abs(demo.cube.position.z + 0.82) < 0.01, 'cube missed the panel plane');
        await shot('intersect');
        await tap(demo.button.node);
        check(demo.cube.position.z > 2, 'cube did not move in front');
        await shot('front');
    }
}

@runScene('WorldLayout')
@testClass('WorldLayoutTest')
export class WorldLayoutTest {
    @testCase
    async reflow () {
        await shot('wide');
        const demo = director.getScene()!.getComponentInChildren(WorldLayoutQA)!;
        const grid = demo.grid.getComponent(UITransform)!;
        const background = demo.panel.node.getChildByName('Background')!.getComponent(UITransform)!;
        const tiles = demo.grid.node.children;
        const checkLayout = (width: number, columns: number): void => {
            check(demo.panel.width === width && background.width === width, 'background did not follow the panel');
            check(grid.width === width - 56 && Math.abs(grid.node.position.x) < 1, 'expected two 28-unit margins');
            const firstRow = tiles.filter(t => Math.abs(t.position.y - tiles[0].position.y) < 1);
            check(tiles.length === 6 && firstRow.length === columns, 'expected ' + columns + ' columns');
        };
        checkLayout(536, 3);
        await tap(demo.resize.node);
        checkLayout(372, 2);
        await shot('narrow');
        await tap(demo.resize.node);
        checkLayout(536, 3);
    }
}

@runScene('WorldScroll')
@testClass('WorldScrollTest')
export class WorldScrollTest {
    @testCase
    async scrollTakeover () {
        await shot('initial');
        const demo = director.getScene()!.getComponentInChildren(WorldScrollQA)!;
        await tap(demo.items[0].node);
        check(demo.clicks === 1, 'short tap missed');
        await shot('tap');
        const row = demo.items[2].node;
        const y = demo.scroll.getScrollOffset().y;
        await gesture([0, 12, 42, 84, 121].map(dy => project(row, 0, dy)));
        const movement = demo.scroll.getScrollOffset().y - y;
        check(Math.abs(movement - 121) < 1, 'expected one upward drag of 121 units, got ' + movement);
        check(demo.clicks === 1, 'scroll triggered a second click');
        await shot('drag');
    }
}

@runScene('WorldMask')
@testClass('WorldMaskTest')
export class WorldMaskTest {
    @testCase
    async nestedMasks () {
        await shot('ellipse');
        const demo = director.getScene()!.getComponentInChildren(WorldMaskQA)!;
        const target = demo.target.node;
        await tap(target);
        check(demo.hits === 1, 'ellipse center missed');
        await tap(target, 0, 92);
        await tap(target, 151, 55);
        check(demo.hits === 1, 'outer rectangle or ellipse leaked');
        await tap(demo.invert.node);
        await tap(target);
        check(demo.hits === 1, 'inverted center accepted a hit');
        await tap(target, 151, 55);
        check(demo.hits === 2, 'inverted corner missed');
        await shot('inverted');
    }
}

@runScene('WorldDynamic')
@testClass('WorldDynamicTest')
export class WorldDynamicTest {
    @testCase
    async reparent () {
        await shot('initial');
        const demo = director.getScene()!.getComponentInChildren(WorldDynamicQA)!;
        const item = demo.item.node;
        await tap(item);
        check(item.parent === demo.slots[1] && !demo.slots[0].children.length, 'transfer to B failed');
        await shot('moved');
        await tap(item);
        check(item.parent === demo.slots[0] && !demo.slots[1].children.length, 'transfer back to A failed');
        await shot('returned');
    }
}

@runScene('WorldHUD')
@testClass('WorldHUDTest')
export class WorldHUDTest {
    @testCase
    async overlayInput () {
        await shot('initial');
        const scene = director.getScene()!;
        const world = scene.getChildByName('World Canvas')!.getComponent(WorldPanelQA)!;
        const hud = scene.getChildByName('HUD Canvas')!.getComponent(WorldPanelQA)!;
        const overlay = hud.action.getComponent(UITransform)!;

        // Both samples lie inside the same world button. Only the first is covered by the HUD.
        const covered = project(world.action.node, 120, 40);
        const exposed = project(world.action.node, -112, 0);
        check(overlay.hitTest(new Vec2(covered.x, covered.y)), 'expected HUD overlap');
        check(!overlay.hitTest(new Vec2(exposed.x, exposed.y)), 'expected an exposed world button');

        await gesture([covered]);
        check(hud.countLabel.string === '点击次数  1' && world.countLabel.string === '点击次数  0', 'HUD click leaked or missed');
        await shot('hud');
        await gesture([exposed]);
        check(hud.countLabel.string === '点击次数  1' && world.countLabel.string === '点击次数  1', 'world click blocked or duplicated');
        await shot('world');
    }
}
