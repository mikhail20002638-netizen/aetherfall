import type { MageElementId } from './MageClassCatalog.js';
export type RuneId = 'forked-formula' | 'seeking-glyph' | 'vampiric-edge' | 'gravity-core' | 'giantism' | 'quick-weave' | 'ember-transmutation' | 'frost-transmutation' | 'storm-transmutation' | 'void-transmutation';
export type SpellSlotId = 'bolt' | 'nova';
export interface RuneEffects {
  readonly extraShots?: number;
  readonly spreadRadians?: number;
  readonly homingStrength?: number;
  readonly lifeSteal?: number;
  readonly pullRadius?: number;
  readonly damageMultiplier?: number;
  readonly radiusMultiplier?: number;
  readonly speedMultiplier?: number;
  readonly cooldownMultiplier?: number;
  readonly elementOverride?: MageElementId;
}
export interface RuneDefinition {
  readonly id: RuneId;
  readonly name: string;
  readonly description: string;
  readonly effects: Readonly<RuneEffects>;
}
export declare const RUNE_CATALOG: readonly RuneDefinition[];
export declare const RUNE_BY_ID: Readonly<Record<RuneId, RuneDefinition>>;
export declare const RUNE_SLOT_LIMIT: number;
