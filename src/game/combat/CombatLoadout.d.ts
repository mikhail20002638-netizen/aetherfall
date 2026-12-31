import type { MageClassId, MageClassDefinition, MageElementId } from './MageClassCatalog.js';
import type { RuneId, RuneEffects, SpellSlotId } from './RuneCatalog.js';
export interface SpellModifiers extends Required<Omit<RuneEffects, 'elementOverride'>> {
  elementOverride: MageElementId | null;
}
export type RuneToggleResult = { ok: true; reason: 'removed' | 'equipped' } | { ok: false; reason: 'unknown' | 'full' | 'unsupported' };
export declare class CombatLoadout {
  constructor(storage?: { getItem(key: string): string | null; setItem(key: string, value: string): void } | null, key?: string);
  getClassId(): MageClassId;
  getClass(): MageClassDefinition;
  selectClass(classId: MageClassId): boolean;
  getRunes(slot: SpellSlotId): RuneId[];
  toggleRune(slot: SpellSlotId, runeId: RuneId): RuneToggleResult;
  getSpellModifiers(slot: SpellSlotId): SpellModifiers;
  getSnapshot(): { classId: MageClassId; boltRunes: RuneId[]; novaRunes: RuneId[] };
}
