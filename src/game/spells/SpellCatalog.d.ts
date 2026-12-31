export interface ProjectileSpellDefinition {
  readonly kind: 'projectile';
  readonly id: string;
  readonly manaCost: number;
  readonly cooldownSeconds: number;
  readonly damage: number;
  readonly speed: number;
  readonly radius: number;
  readonly lifetimeSeconds: number;
}

export interface AreaSpellDefinition {
  readonly kind: 'area';
  readonly id: string;
  readonly manaCost: number;
  readonly cooldownSeconds: number;
  readonly damage: number;
  readonly radius: number;
  readonly effectDurationSeconds: number;
}

export declare const ETHER_BOLT: Readonly<ProjectileSpellDefinition>;
export declare const AETHER_NOVA: Readonly<AreaSpellDefinition>;
