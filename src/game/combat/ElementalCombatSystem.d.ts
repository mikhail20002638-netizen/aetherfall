import type { MageElementId } from './MageClassCatalog.js';
export interface ElementReaction {
  readonly id: string;
  readonly name: string;
  readonly damage: number;
  readonly stunSeconds: number;
  readonly message: string;
}
export declare class ElementalCombatSystem {
  constructor();
  apply(target: object, element: MageElementId, now: number): ElementReaction | null;
  tick(target: object, deltaSeconds: number): number;
  getMovementMultiplier(target: object, now: number): number;
  getDamageTakenMultiplier(target: object, now: number): number;
  clear(): void;
}
