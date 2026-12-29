import * as cc from 'cc';
import { Camera, Canvas, director, EventTouch, input, Input, MeshRenderer, Node, Touch, UITransform, Vec3 } from 'cc';
// @ts-ignore Provided by the automation-framework extension.
import { runScene, testCase, testClass, waitForFrames } from 'db://automation-framework/runtime/test-framework.mjs';
import { screenshot_custom } from '../common/utils';
import { WorldPanelQA } from '../../../cases/ui/26.world-ui/WorldPanelQA';
import { WorldControlsQA } from '../../../cases/ui/26.world-ui/WorldControlsQA';
import { WorldRefreshQA } from '../../../cases/ui/26.world-ui/WorldRefreshQA';
import { WorldCamerasQA } from '../../../cases/ui/26.world-ui/WorldCamerasQA';
import { CanvasBoundsQA } from '../../../cases/ui/26.world-ui/CanvasBoundsQA';
import { WorldPanelWidthQA } from '../../../cases/ui/26.world-ui/WorldPanelWidthQA';
import { GlassDeckViewQA } from '../../../cases/ui/26.world-ui/GlassDeckViewQA';
import { WorldLayoutQA } from '../../../cases/ui/26.world-ui/WorldLayoutQA';
import { WorldWidgetsQA } from '../../../cases/ui/26.world-ui/WorldWidgetsQA';
import { WorldMaskQA } from '../../../cases/ui/26.world-ui/WorldMaskQA';
import { WorldDynamicQA } from '../../../cases/ui/26.world-ui/WorldDynamicQA';

// The project imports test modules even when running an unrelated scene.
const CanvasSpace = Reflect.get(cc, 'CanvasSpace') as typeof cc.CanvasSpace;

function check (condition: boolean, message: string): void {
    if (!condition) throw new Error(director.getScene()!.name + ': ' + message);
}

// Read the active surface, never infer the backend from a scene name or build preset.
function backend (): string {
    check(!!CanvasSpace, 'enable world-ui and rebuild with a matching engine');
    const canvas = director.getScene()!.getComponentsInChildren(Canvas).find(c => c.space === CanvasSpace.WORLD);
    const carrier = canvas?.node.children.find(n => n.name === 'World UI surface');
    const name = carrier?.getComponent(MeshRenderer)?.getSharedMaterial(0)?.effectAsset?.name;
    if (name === 'builtin-unlit') return 'direct';
    if (name === 'for2d/builtin-world-ui-surface') return 'rt';
    throw new Error('Missing or unexpected world UI material: ' + name);
}

async function shot (step: string): Promise<void> {
    await screenshot_custom(5, director.getScene()!.name + '-' + backend() + '-' + step);
}

// Inject screen coordinates at the engine input boundary. Dispatching to the button
// directly would bypass camera selection, the root rectangle and UI masks.
function press (node: Node): (end: Input.EventType) => void {
    let root: Node | null = node;
    while (root && !root.getComponent(Canvas)) root = root.parent;
    const canvas = root!.getComponent(Canvas)!;
    const scene = director.getScene()!;
    const eye = canvas.space === CanvasSpace.WORLD
        ? scene.getChildByName('Main Camera')!.getComponent(Camera)!
        : canvas.cameraComponent || scene.getChildByName('Screen HUD')!.getChildByName('HUD Camera')!.getComponent(Camera)!;
    const point = eye.worldToScreen(node.worldPosition);
    const touch = new Touch(point.x, point.y, 7);
    const send = (type: Input.EventType): void => {
        const active = type === Input.EventType.TOUCH_START ? [touch] : [];
        const event = new EventTouch([touch], false, type, active);
        event.windowId = eye.camera.systemWindowId;
        (input as unknown as { _dispatchEventTouch(e: EventTouch): void })._dispatchEventTouch(event);
    };
    send(Input.EventType.TOUCH_START);
    return send;
}

async function tap (node: Node): Promise<void> {
    const release = press(node);
    await waitForFrames(1);
    release(Input.EventType.TOUCH_END);
    await waitForFrames(3);
}

@runScene('WorldPanel')
@testClass('WorldPanelTest')
export class WorldPanelTest {
    @testCase
    async buttonAndVisibility () {
        await shot('initial');
        const demo = director.getScene()!.getComponentInChildren(WorldPanelQA)!;
        const action = demo.action!;
        const before = demo.countLabel!.string;
        const release = press(action);
        action.visible = false;
        await waitForFrames(2);
        release(Input.EventType.TOUCH_END);
        await tap(action);
        check(demo.countLabel!.string === before, 'hidden button accepted a click');
        await shot('hidden');
        action.visible = true;
        await waitForFrames(3);
        await tap(action);
        check(demo.countLabel!.string.endsWith('1'), 'restored button did not accept the reused touch');
        await shot('restored');
    }
}

@runScene('WorldControls')
@testClass('WorldControlsTest')
export class WorldControlsTest {
    @testCase
    async switchSpace () {
        const mode = backend();
        await shot('world');
        const demo = director.getScene()!.getComponentInChildren(WorldControlsQA)!;
        await tap(demo.space.node);
        check(demo.panel.space === CanvasSpace.SCREEN, 'failed to switch to SCREEN');
        await screenshot_custom(5, 'WorldControls-' + mode + '-screen');
        await tap(demo.space.node);
        check(demo.panel.space === CanvasSpace.WORLD, 'failed to restore WORLD');
        await shot('restored');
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
        check(demo.counts.every(label => label.string === '01'), 'label update missed a panel');
        await shot('text');
        // Keep B clean between the two screenshots. Its in-place upload becomes
        // visible immediately on Direct, and after markWorldDirty on RT.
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
    async secondaryCamera () {
        await shot('occluded');
        const demo = director.getScene()!.getComponentInChildren(WorldCamerasQA)!;
        await tap(demo.target.node);
        check(demo.count.string.endsWith('1'), 'visual occluder blocked input');
        await tap(demo.resize.node);
        check(demo.secondary.targetTexture?.width === 640, 'monitor did not resize');
        await shot('resized');
    }
}

@runScene('CanvasBounds')
@testClass('CanvasBoundsTest')
export class CanvasBoundsTest {
    @testCase
    async clippingAndPicking () {
        await shot('clipped');
        const demo = director.getScene()!.getComponentInChildren(CanvasBoundsQA)!;
        const before = demo.readout.string;
        await tap(demo.outside.node);
        check(demo.readout.string === before, 'hit outside the Canvas');
        await tap(demo.resize.node);
        check(demo.panel.getComponent(UITransform)!.width === 640, 'Canvas did not expand');
        const expanded = demo.readout.string;
        await tap(demo.outside.node);
        check(demo.readout.string !== expanded, 'expanded Canvas rejected the button');
        await shot('expanded');
    }
}

@runScene('WorldPanelComparison')
@testClass('WorldPanelComparisonTest')
export class WorldPanelComparisonTest {
    @testCase
    async widgetAndSampling () {
        await shot('wide');
        const demo = director.getScene()!.getComponentInChildren(WorldPanelWidthQA)!;
        await tap(demo.button!);
        check(demo.panel!.width === 600, 'width did not change');
        await shot('narrow');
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

@runScene('WorldLayout')
@testClass('WorldLayoutTest')
export class WorldLayoutTest {
    @testCase
    async reflow () {
        await shot('initial');
        const demo = director.getScene()!.getComponentInChildren(WorldLayoutQA)!;
        const count = demo.grid.node.children.length;
        await tap(demo.add.node);
        check(demo.grid.node.children.length === count + 1, 'missing tile');
        await tap(demo.resize.node);
        await tap(demo.fade.node);
        check(demo.board.width === 256 && demo.opacity.opacity === 96, 'resize or group opacity did not apply');
        await shot('narrow');
    }
}

@runScene('WorldWidgets')
@testClass('WorldWidgetsTest')
export class WorldWidgetsTest {
    @testCase
    async linkedControls () {
        await shot('initial');
        const demo = director.getScene()!.getComponentInChildren(WorldWidgetsQA)!;
        await tap(demo.presets[2].node);
        check(demo.progress.progress === 0.75 && demo.slider.progress === 0.75, 'progress and slider disagree');
        const before = demo.progress.reverse;
        await tap(demo.reverse.node);
        check(demo.progress.reverse !== before, 'reverse button missed');
        await shot('linked');
    }
}

@runScene('WorldMask')
@testClass('WorldMaskTest')
export class WorldMaskTest {
    @testCase
    async maskInput () {
        await shot('initial');
        const demo = director.getScene()!.getComponentInChildren(WorldMaskQA)!;
        await tap(demo.targets[1].node);
        check(demo.status.string.includes('第 2 列'), 'ellipse center missed');
        await tap(demo.invert.node);
        const inverted = demo.status.string;
        await tap(demo.targets[1].node);
        check(demo.masks[1].inverted && demo.status.string === inverted, 'inverted ellipse accepted its center');
        await shot('inverted');
    }
}

@runScene('WorldDynamic')
@testClass('WorldDynamicTest')
export class WorldDynamicTest {
    @testCase
    async moveAndRecreate () {
        await shot('initial');
        const demo = director.getScene()!.getComponentInChildren(WorldDynamicQA)!;
        const badge = demo.slots[0].children[0];
        await tap(demo.move.node);
        check(!!badge && badge.parent === demo.slots[1], 'badge did not move between panels');
        await shot('moved');
        await tap(demo.spawn.node);
        check(!badge.isValid && !demo.move.interactable, 'badge was not destroyed');
        await tap(demo.spawn.node);
        check(demo.slots[1].children.length === 1 && demo.move.interactable, 'badge was not recreated');
        await shot('recreated');
    }
}
