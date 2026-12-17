import type * as cc from 'cc';
import type { LabGraphics } from '../LabGraphics';

export interface Reading {
    text: string;
    readout?: string;
    [key: string]: unknown;
}
interface Drawing {
    draw(ctx: LabGraphics, view: { width: number; height: number }, shape?: string): void;
}
export interface Angles {
    angleA: number;
    angleB: number;
    nodeAngle: number;
}
export interface Trial {
    steps: number;
    advance?(frame: number): void;
    repair?(): void;
    update(): Reading;
}
export function createScenario(engine: typeof cc, parent: cc.Node, id: string, options: object): Trial;
export function drawScenario(ctx: LabGraphics, view: { width: number; height: number }, model: Trial): void;
export function createCargoCourse(engine: typeof cc, parent: cc.Node, options: object): Drawing & {
    tick(dt: number): void;
    launch(power: number): void;
    releaseGate(): void;
    update(): Reading;
};
export function createProbeCourse(engine: typeof cc, parent: cc.Node, options: object): Drawing & {
    tick(dt: number): void;
    action(name: string, value?: unknown): void;
    snapshot(): Reading;
};
export function createQueryLab(engine: typeof cc, parent: cc.Node): Drawing & {
    cast(shape: string): { collider: cc.Collider2D; normal: cc.Vec2; fraction: number } | undefined;
    drop(landed: () => void): cc.Node;
    readonly actor?: cc.RigidBody2D;
};
export function createIntersectionLab(engine: typeof cc, parent: cc.Node, preset: string): Drawing & {
    snapshot(): Reading;
    moveB(x: number, y: number): void;
};
export function createBoxAngleLab(engine: typeof cc, parent: cc.Node, angles: Angles): Drawing & {
    snapshot(): Reading;
    setAngles(angles: Angles): void;
};
