import type { CollisionSystem, Position2 } from './CollisionSystem.js';

export declare class MovementSystem {
  constructor(collisionSystem: CollisionSystem);
  moveCircle(x: number, z: number, deltaX: number, deltaZ: number, radius: number, out: Position2): void;
  findSafePosition(preferredX: number, preferredZ: number, radius: number, out: Position2): boolean;
}
