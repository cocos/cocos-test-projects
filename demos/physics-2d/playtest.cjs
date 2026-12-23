// Run against the local demo server with Node 20+, Chrome and playwright-core.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { chromium } = require('playwright-core');

const base = process.env.DEMO_URL || 'http://127.0.0.1:48761/';
const status = (page) => page.locator('#status').evaluate((node) => ({ ...node.dataset }));

async function waitFor (page, selector, expected) {
    await page.waitForFunction(([selector, expected]) => {
        const node = document.querySelector(selector);
        return node && Object.entries(expected).every(([key, value]) => node.dataset[key] === String(value));
    }, [selector, expected]);
}

test('2D physics lab', async (t) => {
    const browser = await chromium.launch({ channel: 'chrome' });
    t.after(() => browser.close());
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));

    async function open (backend, scenario) {
        await page.goto(new URL(`?backend=${backend}&scenario=${scenario}`, base).href);
        await waitFor(page, '#status', { ready: true, scenario });
    }

    await t.test('Builtin returns both tangents and distinguishes containment from crossing', async () => {
        await open('builtin', 'intersections');
        const cross = await status(page);
        assert.equal(cross.pointCount, '4');
        for (const { a: [a], b: [b] } of JSON.parse(cross.pointTangents)) {
            assert.equal(Math.hypot(...a), 1);
            assert.equal(Math.hypot(...b), 1);
            assert.ok(Math.abs(a[0] * b[0] + a[1] * b[1]) < 1e-6);
        }
        const view = page.locator('#view');
        await view.scrollIntoViewIfNeeded();
        const rect = await view.boundingBox();
        await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
        await page.mouse.down();
        await page.mouse.move(rect.x - 4, rect.y - 4);
        await page.mouse.up();
        await waitFor(page, '#status', { pointCount: 0, overlaps: false });
        // The entire 84 x 220 box and its two-pixel stroke must remain visible after dragging past the corner.
        const edges = await view.evaluate(canvas => {
            const context = canvas.getContext('2d');
            return [[1, 100], [84, 100], [40, 1], [40, 220]].map(([x, y]) =>
                Array.from(context.getImageData(x, y, 1, 1).data.slice(0, 3)));
        });
        for (const edge of edges) assert.deepEqual(edge, [242, 190, 118]);

        await page.selectOption('#intersection-preset', 'contained');
        await waitFor(page, '#status', { pointCount: 0, overlaps: true });
    });

    for (const backend of ['v2', 'v3']) {
        await t.test(`${backend} keeps angles independent and transfers one compound part`, async () => {
            await open(backend, 'box-angles');
            const before = await status(page);
            await page.fill('#angle-a', '15');
            await page.press('#angle-a', 'Tab');
            const after = await status(page);
            assert.equal(after.sameNode, 'true');
            assert.equal(after.sameBody, 'true');
            assert.notEqual(after.hitAY, before.hitAY);
            assert.equal(after.hitBY, before.hitBY);
            assert.equal(after.normalBX, before.normalBX);

            await page.selectOption('#scenario', 'compound');
            await page.uncheck('#transfer-shape');
            await page.click('#compound-run');
            await waitFor(page, '#status', { finished: true, owner: 'A', countA: 3, countB: 1 });
            const a = await status(page);
            await page.check('#transfer-shape');
            await page.click('#compound-run');
            await waitFor(page, '#status', { finished: true, owner: 'B', countA: 2, countB: 2 });
            const b = await status(page);
            assert.ok(Number(a.massA) > Number(b.massA) && Number(a.massB) < Number(b.massB));
        });
    }

    async function compare (scenario) {
        await page.goto(new URL('compare.html?scenario=' + scenario, base).href);
        await page.locator('#compare-primary:enabled').waitFor();
        return Promise.all(['v2', 'v3'].map(async (version) => {
            const frame = await page.locator('#compare-' + version).elementHandle();
            return frame.contentFrame();
        }));
    }

    await t.test('identical cargo rules deliver through the overload gate on both backends', async () => {
        const [v2, v3] = await compare('cargo');
        await page.click('#compare-primary');
        const shared = { delivered: true, gateRelease: 'overload', launchCount: 1, breakForce: 16, beltSpeed: '2.50' };
        await waitFor(v2, '#status', { ...shared, beltMode: 'pre-solve', gateMode: 'reaction-force' });
        await waitFor(v3, '#status', { ...shared, beltMode: 'surface-material', gateMode: 'joint-event' });
    });

    await t.test('only assisted sweeps prevent physical contact with the obstacle', async () => {
        const frames = await compare('probe');
        for (const assist of [true, false]) {
            await page.setChecked('#compare-assist', assist);
            await Promise.all(frames.map((frame, i) => waitFor(frame, '#status',
                { shape: 'box', assist: i === 1 && assist, hits: 0, x: '76.0' })));
            await page.click('#compare-primary');
            await Promise.all(frames.map((frame) => waitFor(frame, '#status', { moving: true })));
            await waitFor(frames[0], '#status', { moving: false, rayHit: false, hits: 1 });
            await waitFor(frames[1], '#status', { moving: false, rayHit: false, castHit: true, hits: assist ? 0 : 1 });
        }
    });

    await t.test('v3 responds to solver thresholds, belt direction and axis locks', async () => {
        await open('v3', 'materials');
        async function run (scenario) {
            await page.click('#' + scenario + '-run');
            await waitFor(page, '#status', { finished: true });
            return status(page);
        }
        assert.ok(Number((await run('materials')).rebound) > 1);
        await page.fill('#threshold', '12');
        assert.ok(Number((await run('materials')).rebound) < 1);

        await page.selectOption('#scenario', 'surface');
        const forward = await run('surface');
        await page.fill('#hit-threshold', '20');
        await page.fill('#belt-speed', '-2');
        const reverse = await run('surface');
        assert.deepEqual([forward.hits, reverse.hits], ['1', '0']);
        assert.ok(Number(forward.beltTravel) * Number(reverse.beltTravel) < 0);

        await page.selectOption('#scenario', 'compound');
        for (const [locked, free] of [['x', 'y'], ['y', 'x']]) {
            await page.selectOption('#axis-lock', locked);
            const movement = await run('compound');
            assert.ok(Math.abs(Number(movement['d' + locked])) < 0.02);
            assert.ok(Math.abs(Number(movement['d' + free])) > 1);
        }
    });

    await t.test('v3 re-enables the broken joint without restarting the experiment', async () => {
        await open('v3', 'break');
        await page.click('#break-run');
        await waitFor(page, '#status', { finished: true, breakEvents: 1, weakEnabled: false });
        const broken = await status(page);
        await page.click('#break-repair');
        await waitFor(page, '#status', { finished: true, breakEvents: 1, weakEnabled: true, controlBreaks: 0 });
        const repaired = await status(page);
        assert.ok(Number(repaired.weakY) > Number(broken.weakY));
    });

    await t.test('v3 Worker matches the main thread trajectory', async () => {
        await open('v3', 'worker');
        await page.click('#worker-run');
        await waitFor(page, '#status', { finished: true, workerBackend: 'worker', equal: true });
    });

    assert.deepEqual(errors, []);
});
