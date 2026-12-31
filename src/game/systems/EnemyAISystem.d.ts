import type { EnemyArchetype } from '../enemies/EnemyCatalog.js';

export type EnemyAIPhase = 'approach' | 'windup' | 'strike' | 'recover' | 'stunned' | 'defeated';
export interface EnemyAIState {
  archetype: Readonly<EnemyArchetype>;
  phase: EnemyAIPhase;
  timer: number;
  attackCooldown: number;
  attackTargetX: number;
  attackTargetZ: number;
  attackRadius: number;
  attackDamage: number;
  attackNumber: number;
  hasAttackTarget: boolean;
  strikeResolved: boolean;
}

export declare const ENEMY_AI_PHASE: Readonly<{
  APPROACH: 'approach';
  WINDUP: 'windup';
  STRIKE: 'strike';
  RECOVER: 'recover';
  STUNNED: 'stunned';
  DEFEATED: 'defeated';
}>;

export declare class EnemyAISystem {
  createState(archetype: Readonly<EnemyArchetype>, initialCooldown?: number): EnemyAIState;
  update(state: EnemyAIState, deltaSeconds: number, targetDistance: number): EnemyAIPhase | null;
  reset(state: EnemyAIState, initialCooldown?: number): void;
  stun(state: EnemyAIState, durationSeconds: number): boolean;
  defeat(state: EnemyAIState): void;
}
