import { find } from 'cc';
// @ts-ignore
import { runScene, testCase, testClass } from 'db://automation-framework/runtime/test-framework.mjs';
import { CameraScreenScale } from '../../../cases/scene/camera/camera-screen-scale';
import { screenshot_custom } from '../common/utils';

@runScene('camera-screen-scale')
@testClass('CameraScreenScaleTest')
export class CameraScreenScaleTest {
    @testCase
    async compareScales () {
        const demo = find('GameCanvas')!.getComponent(CameraScreenScale)!;
        await screenshot_custom(5, 'camera-scale-serialized');
        try {
            const names = ['native-size', 'three-quarters', 'overlay', 'split', 'global'];
            for (let i = 0; i < names.length; ++i) {
                demo.show(i + 1);
                await screenshot_custom(5, 'camera-scale-' + names[i]);
            }
        } finally {
            demo.show(0);
        }
        await screenshot_custom(5, 'camera-scale-restored');
    }
}
