import type { PermanentUpgradeLevels } from './MetaUpgradeCatalog.js';

export interface GameSaveData {
  version: 1;
  bestScore: number;
  metaCurrency: number;
  permanentUpgrades: PermanentUpgradeLevels;
  codexEntries: string[];
  settings: { soundEnabled: boolean };
  stats: {
    totalRuns: number;
    highestWave: number;
    bossesDefeated: number;
    enemiesDefeated: number;
  };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export declare const SAVE_VERSION: 1;
export declare const SAVE_KEY: 'aetherfall-save';

export declare class GameSaveSystem {
  constructor(storage?: StorageLike | null);
  load(): GameSaveData;
  save(data: GameSaveData): boolean;
}
