export type GamePhase = 'menu' | 'playing' | 'paused' | 'game-over';

export type SignalTone = 'info' | 'success' | 'danger';

export interface GameSnapshot {
  phase: GamePhase;
  health: number;
  maxHealth: number;
  mana: number;
  maxMana: number;
  score: number;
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