import * as cc from 'cc';
import type { WorkerPool } from 'cc';
import { simulateTrajectory } from './models/trajectory-core.js';
import type { Prediction } from './models/trajectory-core.js';

export const trajectoryBoxes = [
    { x: 320, y: 30, width: 596, height: 22, restitution: 0.6 },
    { x: 382, y: 102, width: 132, height: 18, angle: -14, restitution: 0.6 },
    { x: 550, y: 107, width: 22, height: 132, restitution: 0.7 },
];

// Creator's v3 loader exposes a readiness promise, not its WebAssembly.Module.
// Reuse the URL the Web build actually loaded, including its content hash. Never
// import a second WASM asset into the Creator project or guess a CDN location.
async function compileEngineAsset (): Promise<WebAssembly.Module> {
    const resource = performance.getEntriesByType('resource').reverse().find(entry =>
        /\/box2d-v3(?:[-.][\w-]+)*\.wasm(?:[?#]|$)/i.test(entry.name));
    if (!resource) throw new Error('Box2D v3 WASM URL unavailable. Reload the Web build with Resource Timing enabled.');
    const response = await fetch(resource.name, { cache: 'force-cache' });
    if (!response.ok) throw new Error(`Could not load the engine WASM asset (HTTP ${response.status}).`);
    return WebAssembly.compile(await response.arrayBuffer());
}

export class LabWorker {
    private pool?: WorkerPool;
    private module?: Promise<WebAssembly.Module>;
    private destroyed = false;

    async run (angle: number, speed: number) {
        if (this.destroyed) throw new Error('The trajectory lab has been closed.');
        if (!cc.PhysicsSystem2D.PHYSICS_BOX2D_V3) throw new Error('Choose Box2D v3 to run the trajectory lab.');
        if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined'
            || typeof performance === 'undefined' || typeof performance.getEntriesByType !== 'function') {
            throw new Error('This experiment requires Web Workers and WebAssembly. Open the Web build.');
        }
        // A named runtime import would prevent loading projects that stripped WorkerPool.
        const Pool = Reflect.get(cc, 'WorkerPool') as typeof WorkerPool | undefined;
        if (!Pool) throw new Error('Enable Worker and WorkerPool in the Web build.');
        const pool = this.pool ??= new Pool(simulateTrajectory, { maxWorkers: 1, idleReleaseAfter: 0, timeout: 10000 });
        if (pool.backend !== 'worker') throw new Error('No real Web Worker is available for this comparison.');

        this.module ??= compileEngineAsset().catch(error => {
            this.module = undefined;
            throw error;
        });
        const compiled = await this.module;
        const radians = angle * Math.PI / 180;
        const snapshot = {
            gravity: { x: 0, y: -320 },
            body: { x: 62, y: 94, vx: speed * Math.cos(radians), vy: speed * Math.sin(radians), radius: 11, restitution: 0.65 },
            boxes: trajectoryBoxes,
            steps: 240,
            sampleEvery: 4,
            repetitions: 64,
        };
        // Clone compiled code into the Worker. Neither instance shares the active scene's world.
        const worker = await pool.run<Prediction>([snapshot, compiled]);
        const main: Prediction = simulateTrajectory(snapshot, compiled);
        const equal = main.firstContactStep === worker.firstContactStep && main.points.length === worker.points.length
            && main.points.every((point, i) => point === worker.points[i]);
        return {
            points: worker.points,
            firstContactStep: worker.firstContactStep,
            equal,
            backend: pool.backend,
            mainMs: main.computeMs,
            workerMs: worker.computeMs,
        };
    }

    destroy (): void {
        this.destroyed = true;
        this.pool?.terminate();
        this.pool = undefined;
        this.module = undefined;
    }
}
