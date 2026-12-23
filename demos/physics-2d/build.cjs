const fs = require('node:fs/promises');
const path = require('node:path');
const { engine, wasm } = require('./engine.cjs');
const { buildEngine } = require(require.resolve('@cocos/ccbuild', { paths: [engine] }));

const models = path.resolve(__dirname, '../../assets/cases/2D/physics-2d/models');
const output = path.resolve(__dirname, '../../build/physics-2d');

async function build () {
    await fs.mkdir(output, { recursive: true });
    for (const [mode, backend] of [['v2', 'physics-2d-box2d-wasm'], ['v3', 'physics-2d-box2d-v3'], ['builtin', 'physics-2d-builtin']]) {
        await buildEngine({
            engine,
            out: path.join(output, mode),
            mode: 'BUILD',
            platform: 'HTML5',
            moduleFormat: 'esm',
            features: ['base', '2d', 'gfx-empty', 'legacy-pipeline', backend, ...(mode === 'v3' ? ['worker', 'worker-pool'] : [])],
            nativeCodeBundleMode: 'wasm',
            mangleProperties: false,
        });
    }
    const pages = ['index.html', 'demo.mjs', 'geometry-lab.mjs', 'compare.html', 'compare.mjs', 'trajectory-worker.mjs', 'style.css'];
    const shared = ['cargo-course', 'probe-course', 'scenarios', 'query', 'trajectory-core'];
    await Promise.all([
        ...pages.map((file) => fs.copyFile(path.join(__dirname, file), path.join(output, file))),
        ...shared.map((name) => fs.copyFile(path.join(models, name + '.js'), path.join(output, name + '.mjs'))),
    ]);
    const trajectory = await fs.readFile(path.join(__dirname, 'trajectory.mjs'), 'utf8');
    await fs.writeFile(path.join(output, 'trajectory.mjs'),
        trajectory.replace('../../assets/cases/2D/physics-2d/models/trajectory-core.js', './trajectory-core.mjs'));
    await fs.copyFile(wasm, path.join(output, 'trajectory.wasm'));
    console.log(`2D physics demo: ${output}`);
}

build().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
