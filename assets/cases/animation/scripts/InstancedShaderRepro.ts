import {
    _decorator, Camera, Canvas, Color, Component, director, Director, EffectAsset,
    Label, Layers, Material, MeshRenderer, Node, primitives, resources, UITransform, utils, view,
} from 'cc';

const { ccclass } = _decorator;

@ccclass('InstancedShaderRepro')
export class InstancedShaderRepro extends Component {
    private overlay: HTMLPreElement | null = null;
    private restoreMerge: (() => void) | null = null;
    private snapshot: { shader: number; count: number }[] = [];
    private lastResult = '';
    private labelCanvas: Node | null = null;
    private labelCamera: Camera | null = null;
    private rowLabels: Label[] = [];

    start (): void {
        if (typeof document !== 'undefined') {
            this.overlay = document.createElement('pre');
            this.overlay.style.cssText = 'position:fixed;left:12px;top:12px;z-index:9999;color:white;background:#111c;padding:12px;font:14px monospace;pointer-events:none;white-space:pre-wrap;max-width:90vw';
            document.body.appendChild(this.overlay);
        }
        this.show('Loading variant-color.effect...');
        const cameraNode = new Node('Camera');
        this.node.addChild(cameraNode);
        cameraNode.setPosition(0, 0, 10);
        const camera = cameraNode.addComponent(Camera);
        camera.projection = Camera.ProjectionType.ORTHO;
        camera.orthoHeight = 3.5;
        camera.clearColor = new Color(25, 28, 35, 255);
        this.createRowLabels();
        resources.load('variant-color', EffectAsset, (error, effect) => {
            if (error) {
                this.show(`Effect load failed: ${error.message}`);
                console.error(error);
                return;
            }
            this.createDemo(effect);
        });
    }

    private createRowLabels (): void {
        // Render explanatory labels through Cocos UI so they also appear in builds.
        const root = new Node('RowLabels');
        root.layer = Layers.Enum.UI_2D;
        this.node.addChild(root);
        root.addComponent(UITransform);
        const canvas = root.addComponent(Canvas);
        canvas.alignCanvasWithScreen = false;
        const cameraNode = new Node('LabelCamera');
        root.addChild(cameraNode);
        cameraNode.setPosition(0, 0, 1000);
        const camera = cameraNode.addComponent(Camera);
        camera.projection = Camera.ProjectionType.ORTHO;
        camera.visibility = Layers.Enum.UI_2D;
        camera.clearFlags = Camera.ClearFlag.DEPTH_ONLY;
        camera.priority = 100;
        canvas.cameraComponent = camera;
        this.labelCanvas = root;
        this.labelCamera = camera;
        const texts = [
            '上排：开启实例化合批（测试组）\n正确结果：绿、红、绿；错误合批时三个方块同色',
            '下排：关闭实例化合批（对照组）\n正确结果：绿、红、绿；用于对比上排是否异常',
        ];
        for (let i = 0; i < texts.length; i++) {
            const node = new Node(i === 0 ? 'TopRowLabel' : 'BottomRowLabel');
            node.layer = Layers.Enum.UI_2D;
            root.addChild(node);
            const label = node.addComponent(Label);
            label.string = texts[i];
            label.fontSize = 20;
            label.lineHeight = 26;
            label.horizontalAlign = Label.HorizontalAlign.CENTER;
            label.verticalAlign = Label.VerticalAlign.CENTER;
            label.overflow = Label.Overflow.SHRINK;
            label.color = new Color(255, 255, 255, 255);
            this.rowLabels.push(label);
        }
        this.lateUpdate();
    }

    lateUpdate (): void {
        if (!this.labelCanvas || !this.labelCamera) return;
        const size = view.getVisibleSize();
        this.labelCanvas.getComponent(UITransform)!.setContentSize(size);
        this.labelCamera.orthoHeight = size.height / 2;
        // Match the 3D camera's seven-unit vertical span; keep each label above its row.
        this.rowLabels.forEach((label, index) => {
            label.node.setPosition(0, (index === 0 ? 1.75 : -0.05) * size.height / 7, 0);
            label.node.getComponent(UITransform)!.setContentSize(Math.max(1, size.width - 24), size.height * 0.1);
        });
    }

    private createDemo (effect: EffectAsset): void {
        // All six renderers reuse this mesh, including the same index buffer.
        const mesh = utils.createMesh(primitives.box());
        const materials = [true, false].map((instancing) => {
            const material = new Material();
            material.initialize({ effectAsset: effect, defines: { USE_INSTANCING: instancing } });
            return material;
        });
        const top: MeshRenderer[] = [];
        for (let row = 0; row < 2; row++) {
            for (let col = 0; col < 3; col++) {
                const node = new Node(`${row === 0 ? 'Instanced' : 'Reference'}-${col}`);
                this.node.addChild(node);
                node.setPosition((col - 1) * 1.7, row === 0 ? 0.9 : -0.9, 0);
                const renderer = node.addComponent(MeshRenderer);
                renderer.mesh = mesh;
                renderer.setSharedMaterial(materials[row], 0);
                // Public renderer option generates CC_RECEIVE_SHADOW on the model.
                renderer.receiveShadow = col === 1 ? 1 : 0;
                if (row === 0) top.push(renderer);
            }
        }
        // Inspect the real engine batching path. Forward every call unchanged.
        // Internal fields are intentionally used only for diagnostics in this repro.
        this.scheduleOnce(() => this.inspect(top), 0);
    }

    private inspect (renderers: MeshRenderer[]): void {
        const subModels = renderers.map((renderer) => renderer.model!.subModels[0]);
        const shaders = subModels.map((sub) => sub.shaders[0]);
        const passes = subModels.map((sub) => sub.passes[0]);
        const strides = subModels.map((sub) => sub.instancedAttributeBlock.buffer.length);
        const sharedIndexBuffer = subModels.every((sub) => sub.inputAssembler.indexBuffer === subModels[0].inputAssembler.indexBuffer);
        const valid = passes.every((pass) => pass === passes[0])
            && shaders[0] !== shaders[1] && shaders[0] === shaders[2]
            && strides[0] > 0 && strides.every((stride) => stride === strides[0]) && sharedIndexBuffer;
        console.log('[Repro] Preconditions', {
            valid, shaderIDs: shaders.map((shader) => shader.typedID), strides,
            sharedPass: passes.every((pass) => pass === passes[0]),
            sharedIndexBuffer,
        });
        if (!valid) {
            this.show('PRECONDITION FAILED: inspect console. Instancing/shader variants are not active.');
            return;
        }
        const buffer = passes[0].getInstancedBuffer();
        const original = buffer.merge;
        const component = this;
        buffer.merge = function (...args: Parameters<typeof original>): void {
            original.apply(this, args);
            component.snapshot = this.instances.filter((item) => item.count > 0)
                .map((item) => ({ shader: item.shader!.typedID, count: item.count }));
        };
        this.restoreMerge = () => { buffer.merge = original; };
        director.on(Director.EVENT_BEFORE_DRAW, this.beforeDraw, this);
        director.on(Director.EVENT_AFTER_DRAW, this.afterDraw, this);
    }

    private beforeDraw (): void { this.snapshot = []; }

    private afterDraw (): void {
        const count = this.snapshot.reduce((sum, item) => sum + item.count, 0);
        const variants = new Set(this.snapshot.map((item) => item.shader)).size;
        const result = count === 3
            ? (variants === 1 ? 'BUG REPRODUCED: 3 instances share 1 shader batch'
                : 'SEPARATED: 3 instances use 2 shader batches')
            : 'WAITING: expected 3 visible instanced objects; inspect pipeline/camera';
        const text = `InstancedBuffer shader repro\nTOP: instancing ON    / BOTTOM: instancing OFF\nExpected BOTH rows: GREEN - RED - GREEN\n${result}\nActual batches: ${JSON.stringify(this.snapshot)}`;
        this.show(text);
        if (result !== this.lastResult) {
            console.log(`[Repro] ${text}`);
            this.lastResult = result;
        }
    }

    private show (message: string): void {
        if (this.overlay) this.overlay.textContent = message;
    }

    onDestroy (): void {
        this.restoreMerge?.();
        director.off(Director.EVENT_BEFORE_DRAW, this.beforeDraw, this);
        director.off(Director.EVENT_AFTER_DRAW, this.afterDraw, this);
        this.overlay?.remove();
    }
}
