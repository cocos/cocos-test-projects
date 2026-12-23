'use strict';

const jsModule = 'physics-2d-box2d';
const wasmModule = 'physics-2d-box2d-wasm';

// Creator 3.8.4 also uses its experimental Box2D preference when resolving preview modules.
// Only override it for this project when the custom engine exposes separate JS/WASM choices.
async function syncPreview () {
    if (Editor.App.version !== '3.8.4') return;
    const modules = await Editor.Profile.getProject('engine', 'modules.includeModules');
    if (!Array.isArray(modules)) return;
    const wasm = modules.includes(wasmModule);
    if (wasm === modules.includes(jsModule)) return; // Neither or both selected.
    if (!wasm && !await Editor.Profile.getProject('engine', 'modules.cache.' + wasmModule)) return;

    const engine = await Editor.Message.request('engine', 'query-engine-info');
    if (engine?.typescript?.type !== 'custom') return;

    if (await Editor.Profile.getConfig('engine', jsModule) !== wasm) {
        await Editor.Profile.setConfig('engine', jsModule, wasm, 'local');
    }
}

exports.load = syncPreview;
exports.methods = { syncPreview };
