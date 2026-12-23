// Exercise a Creator Web Mobile build of the physics scenes with real touch events.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

test('Creator physics scenes', async (t) => {
    const url = process.env.CREATOR_URL;
    assert.ok(url, 'Set CREATOR_URL to a running Web Mobile build including the physics scenes.');
    const expected = process.env.PHYSICS_BACKEND;
    assert.ok(['box2d-v3', 'box2d-wasm', 'box2d'].includes(expected), 'Set PHYSICS_BACKEND to match the build.');
    const browser = await chromium.launch({ channel: 'chrome' });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 960, height: 640 }, hasTouch: true });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    const wasm = new Set();
    page.on('response', r => {
        if (r.ok() && /\/box2d[^/?#]*\.wasm(?:$|[?#])/i.test(r.url())) wasm.add(r.url());
    });
    await page.goto(url);
    await page.waitForFunction(() => window.cc?.director?.getScene());
    const backend = await page.evaluate(async () => {
        const cc = await System.import('cc');
        window.labScene = () => cc.director.getScene();
        window.labRoot = () => cc.find('Canvas/PhysicsLab') || cc.find('Canvas/DoubleBox');
        window.labLabel = key => window.labRoot()?.getChildByName(key)?.getComponent(cc.Label)?.string;
        window.labReading = () => window.labRoot()?.getComponent('PhysicsLab')?.state;
        return { id: cc.selector.id, shapeCast: !!cc.PhysicsSystem2D.instance.supportsShapeCast };
    });
    t.diagnostic('Running backend ' + backend.id + ', Box2D WASM resources ' + JSON.stringify([...wasm]));
    const v3 = expected === 'box2d-v3';
    assert.equal(backend.id, expected, 'The running backend must match the requested backend');
    assert.equal(backend.shapeCast, v3);
    const v3Asset = /\/box2d-v3(?:[-.][\w-]+)*\.wasm(?:[?#]|$)/i;
    assert.equal([...wasm].some(url => v3Asset.test(url)), v3);
    assert.equal([...wasm].some(url => !v3Asset.test(url)), expected === 'box2d-wasm');
    const reading = () => page.evaluate(() => window.labReading());
    async function open (name, course = true) {
        const scene = 'Physics' + name;
        const loaded = await page.evaluate((id) => window.labScene().name === id || cc.director.loadScene(id), scene);
        assert.ok(loaded, 'Include ' + scene + '.scene in the Web Mobile build');
        await page.waitForFunction(([id, course]) => window.labScene()?.name === id
            && (course ? window.labReading()?.text : window.labLabel('Result')), [scene, course]);
        t.diagnostic(scene);
    }
    async function tap (name) {
        const [x, y] = await page.evaluate((name) => {
            const node = window.labRoot().getChildByName(name);
            if (!node?.activeInHierarchy) throw Error('Missing button ' + name);
            return [node.worldPosition.x, node.worldPosition.y];
        }, name);
        const bounds = await page.locator('#GameCanvas').boundingBox();
        await page.touchscreen.tap(bounds.x + x * bounds.width / 960, bounds.y + (640 - y) * bounds.height / 640);
        await page.evaluate(() => new Promise(resolve => {
            cc.director.once(cc.Director.EVENT_AFTER_DRAW, () => cc.director.once(cc.Director.EVENT_AFTER_DRAW, resolve));
        }));
    }
    async function run (button = 'run') {
        await tap(button);
        await page.waitForFunction(() => window.labReading().finished);
        return reading();
    }

    await open('2DLab', false);
    await tap('Open gap');
    const gap = await page.evaluate(() => window.labLabel('Result'));
    assert.match(gap, v3 ? /Ray\s+CLEAR.+Circle r46\s+BLOCKED/ : /^Ray\s+CLEAR$/);

    await open('BoxAngles', false);
    const details = () => page.evaluate(() => window.labLabel('Detail').split('\n'));
    const before = await details();
    await tap('angleA');
    const after = await details();
    assert.match(before[0], /A  局部 -25°.*射线命中/);
    assert.match(after[0], /A  局部 -10°.*射线命中/);
    assert.equal(after[1], before[1]);

    await open('FixedUpdate', false);
    await tap('hz120');
    await page.waitForFunction(() => /120 Hz.*运行中.*dt = 8\.333 ms/.test(window.labLabel('Result')));
    await tap('pause');
    await page.waitForFunction(() => /已暂停.*本帧 0 步/.test(window.labLabel('Result')));

    await open('CargoStation');
    await tap('launch');
    await page.waitForFunction(() => window.labReading().delivered === 'true');
    assert.equal((await reading()).gateRelease, 'overload');

    await open('RescuePassage');
    await tap('move');
    await page.waitForFunction(() => window.labReading().moving === 'true');
    await page.waitForFunction(() => window.labReading().moving === 'false');
    assert.equal((await reading()).hits, v3 ? '0' : '1');

    await open('ShapeQuery');
    await tap('cast');
    assert.equal((await reading()).hit, false);
    if (v3) {
        await tap('shape');
        await tap('cast');
        assert.equal((await reading()).hit, true);
    }
    await tap('drop');
    await page.waitForFunction(() => window.labReading().landed);

    await open('Materials');
    assert.ok(Number((await run()).rebound) > 0);
    await open('Joints');
    const forward = await run();
    await tap('direction');
    assert.ok(Number(forward.slideX) * Number((await run()).slideX) < 0);
    await open('CollisionFilters');
    const contacts = await run();
    assert.deepEqual([contacts.sensorEnter, contacts.sensorExit, contacts.gateHits], ['1', '1', '1']);
    if (v3) {
        await open('CompoundBody');
        const parts = await run();
        assert.deepEqual([parts.owner, parts.countA, parts.countB], ['B', 2, 2]);
    }
    if (v3) {
        await open('SurfaceMaterial');
        assert.equal((await run()).hits, '1');
        await open('BreakableJoint');
        const broken = await run();
        assert.equal(broken.breakEvents, '1');
        const fixed = await run('repair');
        assert.equal(fixed.weakEnabled, 'true');
        assert.ok(Number(fixed.weakY) > Number(broken.weakY));
        await open('WorkerTrajectory');
        await tap('run');
        await page.waitForFunction(() => !window.labReading().running);
        const prediction = await reading();
        assert.equal(prediction.backend, 'worker', prediction.text);
        assert.equal(prediction.equal, true);
    }
    assert.deepEqual(errors, []);
});
