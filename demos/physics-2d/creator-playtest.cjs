// Exercise the actual project served by Creator, without setting physics state from the test.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

const assets = path.resolve(__dirname, '../../assets/cases/2D/physics-2d');
const backend = process.env.PHYSICS_BACKEND;
const output = process.env.PHYSICS_REPORT;
const base = process.env.CREATOR_URL || 'http://localhost:7456/';

test('Creator 2D physics preview', async (t) => {
    assert.ok(['builtin', 'box2d', 'box2d-wasm'].includes(backend), 'Set PHYSICS_BACKEND to match Creator');
    if (output) fs.mkdirSync(output, { recursive: true });
    const browser = await chromium.launch({ channel: 'chrome' });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1020, height: 740 }, hasTouch: true });
    const errors = [];
    const wasmResponses = new Set();
    page.on('pageerror', err => errors.push(err.message));
    page.on('response', r => {
        if (r.ok() && /box2d.*\.wasm(?:$|[?#])/i.test(r.url())) wasmResponses.add(r.url());
        if (r.status() < 400) return;
        // The project's automation-framework also probes for a separate CCTest run.
        if (r.status() === 404 && ['/testConfig.json', '/favicon.ico'].includes(new URL(r.url()).pathname)) return;
        errors.push(r.status() + ' ' + r.url());
    });
    let scene;
    const canvas = page.locator('#GameCanvas');

    async function open (name) {
        scene = 'Physics' + name;
        const url = new URL(base);
        const { uuid } = JSON.parse(fs.readFileSync(path.join(assets, scene + '.scene.meta')));
        url.searchParams.set('scene', uuid);
        await page.goto(url.href);
        await page.waitForFunction(id => window.cc?.director?.getScene()?.name === id, scene);
        const { configured, actual } = await page.evaluate(async () => ({
            configured: window._CCSettings.engine.engineModules.filter(m => m.startsWith('physics-2d-')),
            actual: (await System.import('cc')).selector.id,
        }));
        assert.deepEqual(configured, ['physics-2d-' + backend], 'Unexpected Creator module selection');
        assert.equal(actual, backend, 'The running physics backend differs from the selected module');
        await page.waitForFunction(() => {
            const root = cc.find('Canvas/PhysicsLab') || cc.find('Canvas/DoubleBox');
            return root?.getChildByName('Result')?.getComponent(cc.Label)?.string;
        });
        const fps = page.locator('#btn-show-fps.checked');
        if (await fps.count()) await fps.click();
    }

    async function tap (button, dx = 0, dy = 0) {
        const [x, y] = await page.evaluate(button => {
            const root = cc.find('Canvas/PhysicsLab') || cc.find('Canvas/DoubleBox');
            const node = root.getChildByName(button);
            return [node.worldPosition.x, node.worldPosition.y];
        }, button);
        const bounds = await canvas.boundingBox();
        await page.touchscreen.tap(bounds.x + (x + dx) * bounds.width / 960,
            bounds.y + (640 - y - dy) * bounds.height / 640);
        // Input dispatch and lateUpdate may happen after the browser reports touchend.
        await page.evaluate(() => new Promise(resolve => {
            cc.director.once(cc.Director.EVENT_AFTER_DRAW, () => cc.director.once(cc.Director.EVENT_AFTER_DRAW, resolve));
        }));
    }

    async function check (step, expected, detail) {
        await page.waitForFunction(([expected, detail]) => {
            const root = cc.find('Canvas/PhysicsLab') || cc.find('Canvas/DoubleBox');
            const text = id => root.getChildByName(id)?.getComponent(cc.Label)?.string || '';
            return new RegExp(expected).test(text('Result')) && (!detail || new RegExp(detail).test(text('Detail')));
        }, [expected.source, detail?.source], { timeout: 12000 });
        const labels = await page.evaluate(() => {
            const root = cc.find('Canvas/PhysicsLab') || cc.find('Canvas/DoubleBox');
            return Object.fromEntries(root.children.map(n => [n.name, n.getComponent(cc.Label)?.string
                || n.getChildByName('Label')?.getComponent(cc.Label)?.string]).filter(([, value]) => value));
        });
        t.diagnostic(JSON.stringify({ scene, step, labels }));
        if (output) await canvas.screenshot({ path: path.join(output, scene + '-' + step + '.png') });
        return labels;
    }

    await open('2DLab');
    const builtin = backend === 'builtin';
    const initial = builtin ? /Intersections +4/ : /BLOCKED/;
    await check('start', initial);
    await tap('Rotate A +15°');
    const first = await check('rotateA', initial);
    assert.match(first.A, /-10°/);
    assert.match(first.B, /35°/);
    await tap('Rotate B +15°');
    assert.match((await check('rotateB', /Intersections|Ray/)).B, /50°/);
    await tap('Reset');
    await tap('Open gap');
    await check('gap', builtin ? /Intersections +0/ : /CLEAR/);
    await tap('Reset');
    await check('reset', initial);

    if (builtin) {
        await open('BuiltinIntersections');
        await check('cross', /4 个边界交点/, /A .*B /);
        await tap('View', 540, 180);
        await check('separate', /分离/);
        for (const [name, pattern] of [
            ['inside', /轮廓重叠或相接 · 0 个/], ['shared', /1 段共边/], ['tangent', /1 个边界交点/],
            ['coincident', /圆周重合/], ['polygon', /[1-9] 个边界交点/],
        ]) {
            await tap('preset');
            await check(name, pattern);
        }
        await tap('reset');
        await check('reset', /4 个边界交点/);
    } else {
        await open('BoxAngles');
        const baseline = await check('start', /共用/, /A  局部 -25°.*射线命中/);
        for (const [button, expected] of [['angleA', /A  局部 -10°/], ['angleB', /B  局部 50°/],
            ['nodeAngle', /A  局部 -10° · 世界 5°/], ['reset', /A  局部 -25°/]]) {
            await tap(button);
            const next = await check(button, /共用/, expected);
            if (button === 'angleA') assert.equal(next.Detail.split('\n')[1], baseline.Detail.split('\n')[1]);
            if (button === 'nodeAngle') assert.match(next.Detail, /世界 65°/);
        }
        await open('CompoundBody');
        await tap('pause');
        const before = await check('start', /归属 A.*3 \/ 1/);
        await tap('transfer');
        const after = await check('transfer', /归属 B.*2 \/ 2/);
        assert.equal(before.Result.split('合计质量')[1], after.Result.split('合计质量')[1]);
        await tap('pause');
        // Observe two distinct world positions. The wheel must move with B after rebinding.
        const position = await page.evaluate(() => cc.find('Simulation/B').worldPosition.y);
        await page.waitForFunction(y => {
            const b = cc.find('Simulation/B');
            const circle = cc.find('Simulation/Wheel').getComponent('cc.CircleCollider2D');
            return Math.abs(b.worldPosition.y - y) > 3 && Math.abs(circle.worldPosition.y + 40 - b.worldPosition.y) < 0.1;
        }, position);
        await tap('pause');
        await tap('transfer');
        await check('return', /归属 A.*3 \/ 1/);
        await tap('reset');
        await open('LegacyScale');
        await check('start', /质量 6\.00.*命中 0/);
        await tap('scale');
        await check('scaled', /质量 12\.00.*命中 3/);
        await tap('reset');
        await check('reset', /质量 6\.00.*命中 0/);
        await open('ScaleBinding');
        await check('start', /质量 4\.00.*质量 2\.00.*命中 0/);
        await tap('scale');
        await check('scaled', /质量 8\.00.*质量 2\.00.*命中 2/);
        await tap('apply');
        await check('apply', /质量 8\.00.*质量 4\.00.*命中 3/);
        await tap('unbind');
        await check('unbind', /质量 12\.00.*B 无碰撞体.*命中 3/);
        await tap('reset');
        await check('reset', /质量 4\.00.*质量 2\.00.*命中 0/);
        await open('SolverOptions');
        const end = /90 \/ 90/;
        const defaults = await check('start', end);
        async function readSwitches () {
            return page.evaluate(async () => {
                const world = (await System.import('cc')).PhysicsSystem2D.instance.physicsWorld.impl;
                return [world.GetContinuousPhysics(), world.GetWarmStarting()];
            });
        }
        assert.deepEqual(await readSwitches(), [true, true]);
        let reduced, cold;
        for (const button of ['continuous', 'velocity', 'position', 'warm', 'retry', 'reset']) {
            await tap(button);
            const state = await check(button, end);
            if (button === 'continuous') {
                assert.deepEqual(await readSwitches(), [false, true]);
                assert.match(state.continuous, /关/);
                assert.match(defaults.Result, /被薄墙拦住/);
                assert.match(state.Result, /穿过薄墙/);
            }
            if (button === 'position' || button === 'velocity') assert.match(state[button], / 1$/);
            if (button === 'position') reduced = state.Result;
            if (button === 'warm') {
                assert.deepEqual(await readSwitches(), [false, false]);
                assert.match(state.warm, /关/);
                cold = state.Result;
                assert.notEqual(cold, reduced);
            }
            if (button === 'retry') assert.equal(state.Result, cold);
            if (button === 'reset') {
                assert.deepEqual(await readSwitches(), [true, true]);
                assert.equal(state.Result, defaults.Result);
            }
        }
    }
    assert.equal(wasmResponses.size > 0, backend === 'box2d-wasm', 'Unexpected Box2D WASM download in Chrome');
    for (const url of wasmResponses) t.diagnostic('Box2D WASM loaded from ' + url);
    assert.deepEqual(errors, []);
});
