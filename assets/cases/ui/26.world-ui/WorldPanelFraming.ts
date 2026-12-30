import { _decorator, Component, director, Quat, Vec3 } from 'cc';
import { EDITOR_NOT_IN_PREVIEW } from 'cc/env';

const { ccclass, executeInEditMode, property } = _decorator;

// Both editors own the view and its per-scene bookmarks. Never write to their profiles.
interface SceneView {
    readonly is2D: boolean;
    readonly _currentUuid: string;
    readonly _cameraInfos: Record<string, unknown>;
    focus (nodes: null, info: { position: Vec3; rotation: Quat; viewCenter: Vec3 }, immediate: boolean): void;
}

// Editor-only component on the main camera of the world UI examples.
@ccclass('WorldPanelFraming')
@executeInEditMode
export class WorldPanelFraming extends Component {
    @property({ visible: false })
    yawOffset = 0;

    onLoad (): void {
        if (!EDITOR_NOT_IN_PREVIEW || typeof requestAnimationFrame !== 'function') return;

        const host = globalThis as typeof globalThis & {
            cli?: { Scene?: { Camera?: SceneView } };
            cce?: { Camera?: SceneView };
        };
        const pink = host.cli?.Scene?.Camera;
        const view = pink ?? host.cce?.Camera;
        if (!view?.focus || !view._cameraInfos) return;

        const id = this.node.scene.uuid;
        const initial = view._cameraInfos;
        const active = (): boolean => this.isValid && this.node.scene === director.getScene();
        const frame = (): void => {
            if (!active() || view._currentUuid !== id || view.is2D || view._cameraInfos[id]) return;

            // Start just in front of the game camera so its gizmo stays behind the eye.
            const position = Vec3.scaleAndAdd(new Vec3(), this.node.worldPosition, this.node.forward, 0.4);
            const rotation = this.node.worldRotation.clone();
            Quat.rotateY(rotation, rotation, this.yawOffset * Math.PI / 180);
            const forward = Vec3.transformQuat(new Vec3(), new Vec3(0, 0, -1), rotation);
            const viewCenter = Vec3.scaleAndAdd(new Vec3(), position, forward, -Vec3.dot(position, forward));
            view.focus(null, { position, rotation, viewCenter }, true);
        };

        // PinK loads the bookmark table asynchronously. Creator animates its default focus for 300 ms.
        const deadline = Date.now() + 3000;
        const waitForView = (): void => {
            if (!active() || Date.now() > deadline) return;
            if (view._currentUuid !== id || (pink && view._cameraInfos === initial)) {
                requestAnimationFrame(waitForView);
            } else if (pink) {
                frame();
            } else {
                setTimeout(frame, 350);
            }
        };
        requestAnimationFrame(waitForView);
    }
}
