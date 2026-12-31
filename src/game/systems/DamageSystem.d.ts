export interface DamageableTarget {
  health: number;
}

export declare class DamageSystem {
  constructor();
  createAttackToken(): object;
  apply(target: DamageableTarget, amount: number, attackToken: object): boolean;
}
