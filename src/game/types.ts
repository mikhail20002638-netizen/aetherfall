import type { UpgradeId } from './progression/UpgradeCatalog.js';

export type GamePhase = 'menu' | 'playing' | 'paused' | 'upgrade' | 'game-over';

export type SignalTone = 'info' | 'success' | 'danger';

export type MetaUpgradeId = 'vitality' | 'reservoir' | 'spellcraft';
export type QualityLevel = 'low' | 'medium' | 'high';
export type CodexEntryId = 'ether-bolt' | 'aether-nova' | 'stalker' | 'brute' | 'warden';

export interface MetaUpgradeView {
  id: MetaUpgradeId;
  title: string;
  description: string;
  rank: number;
  maxRank: number;
  nextCost: number | null;
}

export interface AchievementView {
  id: 'first-step' | 'hunter' | 'warden-slayer' | 'rift-explorer' | 'veteran';
  title: string;
  description: string;
  reward: number;
  progress: number;
  target: number;
  unlocked: boolean;
}

export interface CodexEntryView {
  id: CodexEntryId;
  category: 'spell' | 'enemy';
  title: string;
  description: string;
  discovered: boolean;
}

export interface MetaProgressionSnapshot {
  sigils: number;
  bestScore: number;
  completedRuns: number;
  totalKills: number;
  totalBossKills: number;
  bestWave: number;
  achievements: readonly AchievementView[];
  settings: { soundEnabled: boolean; quality: QualityLevel; volume: number };
  upgrades: readonly MetaUpgradeView[];
  codex: readonly CodexEntryView[];
}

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
  meta: MetaProgressionSnapshot;
  phase: GamePhase;
  health: number;
  maxHealth: number;
  mana: number;
  maxMana: number;
  score: number;
  kills: number;
  runReward: number;
  bestScore: number;
  wave: number;
  enemies: number;
}

export interface GameSignal {
  type: 'toast';
  text: string;
  tone: SignalTone;
}

export type SnapshotListener = (snapshot: GameSnapshot) => void;
export type SignalListener = (signal: GameSignal) => void;