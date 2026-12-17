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

    await t.test('only assisted sweeps prevent physical contact with the obstacle', async () => {
        await page.goto(new URL('compare.html?scenario=probe', base).href);
        await page.locator('#compare-primary:enabled').waitFor();
        const frames = await Promise.all(['v2', 'v3'].map(async (version) => {
            const frame = await page.locator('#compare-' + version).elementHandle();
            return frame.contentFrame();
        }));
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

    assert.deepEqual(errors, []);
});
