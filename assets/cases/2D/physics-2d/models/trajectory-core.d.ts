interface Point {
    x: number;
    y: number;
}

interface TrajectorySnapshot {
    gravity: Point;
    body: Point & { vx: number; vy: number; radius: number; restitution?: number };
    boxes: (Point & { width: number; height: number; angle?: number; restitution?: number })[];
    steps?: number;
    sampleEvery?: number;
    repetitions?: number;
}

export interface Prediction {
    points: Float32Array;
    firstContactStep: number | null;
    computeMs: number;
}

export function simulateTrajectory (snapshot: TrajectorySnapshot, compiledModule: WebAssembly.Module): Prediction;
