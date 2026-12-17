// WorkerPool serializes this whole function. Keep it synchronous and self-contained:
// the only inputs are structured-cloned numbers and a compiled WebAssembly.Module.
// Each call creates an isolated WASM instance. No engine handles or scene objects cross threads.
export function simulateTrajectory (snapshot, compiledModule) {
    const pixelsPerMeter = 32;
    const fixedStep = 1 / 60;
    const subSteps = 4;

    function meters (value) {
        if (!Number.isFinite(value) || !Number.isFinite(Math.fround(value / pixelsPerMeter))) {
            throw new RangeError('Trajectory coordinates, dimensions, and speeds must be finite.');
        }
        return value / pixelsPerMeter;
    }

    function positiveDimension (value) {
        const dimension = meters(value);
        if (Math.fround(dimension) <= 0) throw new RangeError('Trajectory dimensions must be positive.');
        return dimension;
    }

    function restitution (value = 0.2) {
        if (!Number.isFinite(value) || value < 0 || value > 1) {
            throw new RangeError('Trajectory restitution must be between zero and one.');
        }
        return value;
    }

    function boundedInteger (value, limit, field) {
        if (!Number.isInteger(value) || value < 1 || value > limit) {
            throw new RangeError(`${field} must be an integer from 1 to ${limit}.`);
        }
        return value;
    }

    const { gravity, body, boxes, steps = 120, sampleEvery = 4, repetitions = 1 } = snapshot;
    boundedInteger(steps, 600, 'steps');
    boundedInteger(sampleEvery, 600, 'sampleEvery');
    boundedInteger(repetitions, 64, 'repetitions');
    if (!Array.isArray(boxes) || boxes.length > 64) throw new RangeError('Trajectory supports up to 64 boxes.');

    const gravityX = meters(gravity.x);
    const gravityY = meters(gravity.y);
    const startX = meters(body.x);
    const startY = meters(body.y);
    const velocityX = meters(body.vx);
    const velocityY = meters(body.vy);
    const radius = positiveDimension(body.radius);
    const circleRestitution = restitution(body.restitution);
    const obstacles = boxes.map(({ x, y, width, height, angle = 0, restitution: bounce }) => {
        if (!Number.isFinite(angle)) throw new RangeError('Trajectory box angles must be finite.');
        return {
            x: meters(x),
            y: meters(y),
            halfWidth: positiveDimension(width / 2),
            halfHeight: positiveDimension(height / 2),
            angle: (angle % 360) * Math.PI / 180,
            restitution: restitution(bounce),
        };
    });

    let api;
    const imports = {
        env: { emscripten_notify_memory_growth () {} },
        wasi_snapshot_preview1: {
            proc_exit (status) { throw new Error(`Box2D trajectory WASM exited with status ${status}.`); },
            clock_time_get (clock, _precision, output) {
                const ms = clock === 0 ? Date.now() : performance.now();
                const nanoseconds = Math.floor(ms * 1e6);
                const view = new DataView(api.memory.buffer);
                view.setUint32(output, nanoseconds % 0x100000000, true);
                view.setUint32(output + 4, Math.floor(nanoseconds / 0x100000000), true);
                return 0;
            },
            fd_write (fd, vectors, count, written) {
                const buffer = api.memory.buffer;
                const view = new DataView(buffer);
                const decoder = new TextDecoder();
                let total = 0;
                let message = '';
                for (let i = 0; i < count; ++i) {
                    const address = vectors + i * 8;
                    const start = view.getUint32(address, true);
                    const size = view.getUint32(address + 4, true);
                    message += decoder.decode(new Uint8Array(buffer, start, size), { stream: true });
                    total += size;
                }
                message = (message + decoder.decode()).trim();
                if (message) {
                    if (fd === 2) console.warn(message);
                    else console.log(message);
                }
                view.setUint32(written, total, true);
                return 0;
            },
        },
    };
    api = new WebAssembly.Instance(compiledModule, imports).exports;
    api._initialize?.();
    const startTime = performance.now();
    const points = new Float32Array((Math.ceil(steps / sampleEvery) + 1) * 2);
    const scratch = api.b2v3_alloc(12);
    if (!scratch) throw new Error('Failed to allocate trajectory result storage.');
    let firstContactStep = null;
    try {
        for (let run = 0; run < repetitions; ++run) {
            const world = api.b2v3_worldCreate(gravityX, gravityY, 1);
            if (!world) throw new Error('Failed to create a trajectory world.');
            try {
                for (let i = 0; i < obstacles.length; ++i) {
                    const box = obstacles[i];
                    const staticBody = api.b2v3_bodyCreate(world, 0, box.x, box.y, box.angle);
                    if (!staticBody || !api.b2v3_shapeBox(staticBody, 0, 0, box.halfWidth, box.halfHeight, 0, 0, 0.2, box.restitution, 0, 1, 1)) {
                        throw new Error('Failed to create a trajectory obstacle.');
                    }
                }
                const circle = api.b2v3_bodyCreate(world, 2, startX, startY, 0);
                if (!circle) throw new Error('Failed to create a trajectory body.');
                const shape = api.b2v3_shapeCircle(circle, 0, 0, radius, 1, 0.2, circleRestitution, 0, 1, 1);
                if (!shape) throw new Error('Failed to create a trajectory circle.');
                api.b2v3_bodySetVelocity(circle, velocityX, velocityY);
                points[0] = startX * pixelsPerMeter;
                points[1] = startY * pixelsPerMeter;
                let sampleIndex = 2;
                firstContactStep = null;
                for (let step = 1; step <= steps; ++step) {
                    api.b2v3_worldStep(world, fixedStep, subSteps);
                    if (firstContactStep === null) {
                        const count = api.b2v3_worldEventCount(world);
                        for (let index = 0; index < count; ++index) {
                            api.b2v3_worldEvent(world, index, scratch);
                            const event = new Uint32Array(api.memory.buffer, scratch, 3);
                            if (event[0] === 0 && (event[1] === shape || event[2] === shape)) {
                                firstContactStep = step;
                                break;
                            }
                        }
                    }
                    if (step % sampleEvery === 0 || step === steps) {
                        api.b2v3_bodyReadTransform(circle, scratch);
                        const position = new Float32Array(api.memory.buffer, scratch, 2);
                        points[sampleIndex++] = position[0] * pixelsPerMeter;
                        points[sampleIndex++] = position[1] * pixelsPerMeter;
                    }
                }
            } finally {
                api.b2v3_worldDestroy(world);
            }
        }
    } finally {
        api.b2v3_free(scratch);
    }
    return { points, firstContactStep, computeMs: performance.now() - startTime };
}
