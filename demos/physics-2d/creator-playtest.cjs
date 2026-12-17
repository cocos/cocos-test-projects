// Exercise a Creator Web Mobile build of the physics scenes with real touch events.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

test('Creator physics scenes', async (t) => {
    const url = process.env.CREATOR_URL;
    assert.ok(url, 'Set CREATOR_URL to a running Web Mobile build including the physics scenes.');
    const browser = await chromium.launch({ channel: 'chrome' });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 960, height: 640 }, hasTouch: true });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.goto(url);
    await page.waitForFunction(() => window.cc?.director?.getScene());
    const backend = await page.evaluate(async () => {
        const cc = await System.import('cc');
        window.labScene = () => cc.director.getScene();
        window.labRoot = () => cc.find('Canvas/PhysicsLab');
        window.labReading = () => window.labRoot()?.getComponent('PhysicsLab')?.state;
        const physics = cc.PhysicsSystem2D.instance;
        return physics.supportsColliderIntersections ? 'builtin' : physics.supportsShapeCast ? 'v3' : 'v2';
    });
    t.diagnostic('Selected backend ' + backend);
    const v3 = backend === 'v3';
    const reading = () => page.evaluate(() => window.labReading());
    async function open (name) {
        const scene = 'Physics' + name;
        const loaded = await page.evaluate((id) => window.labScene().name === id || cc.director.loadScene(id), scene);
        assert.ok(loaded, 'Include ' + scene + '.scene in the Web Mobile build');
        await page.waitForFunction((id) => window.labScene()?.name === id && window.labReading()?.text, scene);
    }
    async function tap (name, dx = 0, dy = 0) {
        const [x, y] = await page.evaluate((name) => {
            const node = window.labRoot().getChildByName(name);
            if (!node?.activeInHierarchy) throw Error('Missing button ' + name);
            return [node.worldPosition.x, node.worldPosition.y];
        }, name);
        await page.touchscreen.tap(x + dx, 640 - y - dy);
    }
    async function run (button = 'run') {
        await tap(button);
        await page.waitForFunction(() => window.labReading().finished);
        return reading();
    }

    if (backend === 'builtin') {
        await open('BuiltinIntersections');
        assert.equal((await reading()).pointCount, 4);
        await tap('View', 540, 180);
        assert.equal((await reading()).overlaps, false);
        await tap('preset');
        assert.equal((await reading()).overlaps, true);
        assert.equal((await reading()).pointCount, 0);
    } else {
        await open('CargoStation');
        await tap('launch');
        await page.waitForFunction(() => window.labReading().delivered === 'true');
        assert.equal((await reading()).gateRelease, 'overload');

        await open('RescuePassage');
        await tap('move');
        await page.waitForFunction(() => window.labReading().moving === 'true');
        await page.waitForFunction(() => window.labReading().moving === 'false');
        assert.equal((await reading()).hits, v3 ? '0' : '1');

        await open('BoxAngles');
        const before = await reading();
        await tap('angleA');
        const after = await reading();
        assert.notEqual(after.hitAY, before.hitAY);
        assert.equal(after.hitBY, before.hitBY);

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
