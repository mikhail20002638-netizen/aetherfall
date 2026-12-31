import type { CodexEntryId, MetaProgressionSnapshot, MetaUpgradeId, QualityLevel } from '../types';

export interface MetaStorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface MetaPurchaseResult {
  ok: boolean;
  reason: 'purchased' | 'unknown' | 'maxed' | 'insufficient';
}

export interface StartingBonuses {
  maxHealth: number;
  maxMana: number;
  boltDamage: number;
}

export declare class MetaProgressionStore {
  constructor(storage?: MetaStorageAdapter | null, key?: string);
  getSnapshot(): MetaProgressionSnapshot;
  getStartingBonuses(): StartingBonuses;
  purchaseUpgrade(upgradeId: MetaUpgradeId): MetaPurchaseResult;
  recordRun(result?: { score?: number; kills?: number; wave?: number }): number;
  setBestScore(score: number): boolean;
  unlockCodexEntry(entryId: CodexEntryId): boolean;
  setSoundEnabled(enabled: boolean): void;
  setQuality(quality: QualityLevel): boolean;
  setVolume(volume: number): boolean;
}
