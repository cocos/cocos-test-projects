const fs = require('node:fs');
const path = require('node:path');

// Resolve the engine and its dependencies from the same checkout.
const engine = path.resolve(process.env.ENGINE_ROOT || path.join(__dirname, '../../../cocos4'));
const wasm = path.join(engine, 'native/external/emscripten/box2d-v3/box2d-v3.wasm');
if (!fs.existsSync(wasm)) {
    throw new Error(`Missing ${wasm}. Set ENGINE_ROOT to a cocos4 checkout with Box2D v3 and install its external dependencies.`);
}

module.exports = { engine, wasm };
