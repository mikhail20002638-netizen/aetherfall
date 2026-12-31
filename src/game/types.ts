import type { UpgradeId } from './progression/UpgradeCatalog.js';
import type { PermanentUpgradeLevels } from './profile/MetaUpgradeCatalog.js';

export type GamePhase = 'menu' | 'playing' | 'paused' | 'upgrade' | 'game-over';

export type SignalTone = 'info' | 'success' | 'danger';

export interface UpgradeChoice {
  id: UpgradeId;
  name: string;
  description: string;
}

export interface GameSnapshot {
  level: number;
  experience: number;
  experienceToNext: number;
  upgradeChoices: readonly UpgradeChoice[];
  phase: GamePhase;
  health: number;
  maxHealth: number;
  mana: number;
  maxMana: number;
  score: number;
  bestScore: number;
  wave: number;
  enemies: number;
  metaCurrency: number;
  permanentUpgrades: Readonly<PermanentUpgradeLevels>;
  codexEntries: readonly string[];
  soundEnabled: boolean;
  runBankedShards: number;
  stats: Readonly<{
    totalRuns: number;
    highestWave: number;
    bossesDefeated: number;
    enemiesDefeated: number;
  }>;
}

export interface GameSignal {
  type: 'toast';
  text: string;
  tone: SignalTone;
}

export type SnapshotListener = (snapshot: GameSnapshot) => void;
export type SignalListener = (signal: GameSignal) => void;