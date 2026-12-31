export interface EnemyArchetype {
  readonly id: 'stalker' | 'brute' | 'warden';
  readonly displayName: string;
  readonly health: number;
  readonly experienceReward: number;
  readonly speed: number;
  readonly colliderRadius: number;
  readonly preferredDistance: number;
  readonly attackRange: number;
  readonly attackRadius: number;
  readonly telegraphSeconds: number;
  readonly strikeSeconds: number;
  readonly recoverySeconds: number;
  readonly attackCooldown: number;
  readonly damage: number;
  readonly secondaryAttackRadius?: number;
  readonly secondaryDamage?: number;
  readonly secondaryTelegraphSeconds?: number;
  readonly modelScale: number;
}

export declare const ENEMY_ARCHETYPES: Readonly<Record<'stalker' | 'brute' | 'warden', Readonly<EnemyArchetype>>>;
