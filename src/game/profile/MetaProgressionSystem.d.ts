import type { MetaUpgradeId, PermanentUpgradeLevels } from './MetaUpgradeCatalog.js';
import type { GameSaveData, GameSaveSystem } from './GameSaveSystem.js';

export interface MetaProgressionSnapshot {
  metaCurrency: number;
  bestScore: number;
  permanentUpgrades: PermanentUpgradeLevels;
  codexEntries: string[];
  soundEnabled: boolean;
  stats: GameSaveData['stats'];
}

export interface RunEndSummary {
  score: number;
  wave: number;
  bossesDefeated?: number;
  enemiesDefeated?: number;
}

export interface MetaPurchaseResult {
  success: boolean;
  reason: 'purchased' | 'max-level' | 'insufficient-funds';
  cost: number;
  level: number;
}

export declare class MetaProgressionSystem {
  constructor(saveSystem: GameSaveSystem);
  recordBestScore(score: number): boolean;
  recordRunEnd(summary: RunEndSummary): number;
  unlockCodexEntry(entryId: string): boolean;
  setSoundEnabled(enabled: boolean): boolean;
  purchaseUpgrade(upgradeId: MetaUpgradeId): MetaPurchaseResult | null;
  getPermanentBonuses(): { maxHealth: number; maxMana: number; manaRegeneration: number };
  getSnapshot(): MetaProgressionSnapshot;
  getBestScore(): number;
  getSoundEnabled(): boolean;
  getUpgradeLevel(upgradeId: MetaUpgradeId): number;
}
