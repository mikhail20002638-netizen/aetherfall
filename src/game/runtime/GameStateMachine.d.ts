import type { GamePhase } from '../types';

export declare class GameStateMachine {
  readonly phase: GamePhase;
  constructor(initialPhase?: GamePhase);
  transition(nextPhase: GamePhase): GamePhase;
}
