export type ComboRank = 'D' | 'C' | 'B' | 'A' | 'S' | 'SS' | 'SSS';
export interface ComboSnapshot {
  score: number;
  rank: ComboRank;
  multiplier: number;
  timeRemaining: number;
  lastAction: 'none' | 'hit' | 'dodge' | 'reaction';
}
export declare class ComboSystem {
  constructor();
  registerHit(): void;
  registerDodge(): void;
  registerReaction(): void;
  update(deltaSeconds: number): void;
  getSnapshot(): ComboSnapshot;
  reset(): void;
}
