import { simulateTrajectory } from '../../assets/cases/2D/physics-2d/models/trajectory-core.js';

const defaultWasm = new URL('./trajectory.wasm', import.meta.url);
let defaultModule;

async function compile (source) {
    if (typeof source === 'string' || source instanceof URL) {
        const response = await fetch(source);
        if (!response.ok) throw new Error(`Failed to load Box2D trajectory WASM (${response.status}).`);
        source = await response.arrayBuffer();
    }
    return WebAssembly.compile(source);
}

function getDefaultModule () {
    // Reuse compiled code in each worker realm. A failed load can be retried.
    defaultModule ??= compile(defaultWasm).catch((error) => {
        defaultModule = undefined;
        throw error;
    });
    return defaultModule;
}

/**
 * Predict one circle's trajectory against static boxes in an isolated Box2D v3 world.
 * Coordinates, extents, velocities and gravity in the snapshot use scene units.
 * Box angle is in degrees. Sample points contain flat x/y pairs, including start and finish.
 * `computeMs` includes world creation, stepping, and sampling, after loading WASM.
 */
export async function predictTrajectory (snapshot, wasmSource) {
    const module = wasmSource === undefined ? await getDefaultModule() : await compile(wasmSource);
    return simulateTrajectory(snapshot, module);
}
