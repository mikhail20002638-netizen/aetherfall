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

export const ETHER_BOLT: ProjectileSpellDefinition = Object.freeze({
  kind: 'projectile',
  id: 'ether-bolt',
  manaCost: 18,
  cooldownSeconds: 0.31,
  damage: 38,
  speed: 18,
  radius: 0.17,
  lifetimeSeconds: 1.35,
});

export const AETHER_NOVA: AreaSpellDefinition = Object.freeze({
  kind: 'area',
  id: 'aether-nova',
  manaCost: 36,
  cooldownSeconds: 4.8,
  damage: 52,
  radius: 5.1,
  effectDurationSeconds: 0.46,
});
