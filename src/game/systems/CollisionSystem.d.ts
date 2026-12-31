export interface CircleObstacle {
  readonly id?: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}

export interface Position2 {
  x: number;
  z: number;
}

export declare class CollisionSystem {
  constructor(boundaryRadius: number, obstacles: readonly CircleObstacle[], maxIterations?: number);
  isCircleFree(x: number, z: number, radius: number): boolean;
  findFreePosition(preferredX: number, preferredZ: number, radius: number, out: Position2): boolean;
  moveCircle(startX: number, startZ: number, deltaX: number, deltaZ: number, radius: number, out: Position2): void;
  segmentIntersectsCircle(
    startX: number, startZ: number, endX: number, endZ: number,
    centerX: number, centerZ: number, radius: number,
  ): boolean;
  segmentHitsAnyObstacle(startX: number, startZ: number, endX: number, endZ: number, movingRadius?: number): boolean;
}
