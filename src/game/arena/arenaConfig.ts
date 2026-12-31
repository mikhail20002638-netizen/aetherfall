export interface ArenaObstacle {
  readonly id: string;
  readonly kind: 'pillar' | 'ruin';
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}

export const ARENA_RADIUS = 16.35;
export const PLAYER_COLLIDER_RADIUS = 0.58;
export const ENEMY_COLLIDER_RADIUS = 0.66;

const pillarRingRadius = 11.6;
export const PILLAR_OBSTACLES: readonly ArenaObstacle[] = Object.freeze(
  Array.from({ length: 8 }, (_, index) => {
    const angle = (Math.PI * 2 * index) / 8 + Math.PI / 8;
    return Object.freeze({
      id: `pillar-${index + 1}`,
      kind: 'pillar' as const,
      x: Math.cos(angle) * pillarRingRadius,
      z: Math.sin(angle) * pillarRingRadius,
      radius: 0.72,
    });
  }),
);

export const RUIN_OBSTACLES: readonly ArenaObstacle[] = Object.freeze([
  Object.freeze({ id: 'ruin-north', kind: 'ruin' as const, x: 0, z: 14.15, radius: 0.98 }),
  Object.freeze({ id: 'ruin-east', kind: 'ruin' as const, x: 14.15, z: 0, radius: 0.98 }),
  Object.freeze({ id: 'ruin-south', kind: 'ruin' as const, x: 0, z: -14.15, radius: 0.98 }),
  Object.freeze({ id: 'ruin-west', kind: 'ruin' as const, x: -14.15, z: 0, radius: 0.98 }),
]);

export const ARENA_OBSTACLES: readonly ArenaObstacle[] = Object.freeze([
  ...PILLAR_OBSTACLES,
  ...RUIN_OBSTACLES,
]);
