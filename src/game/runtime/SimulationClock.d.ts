export declare class SimulationClock {
  readonly maxDeltaSeconds: number;
  readonly paused: boolean;
  constructor(maxDeltaSeconds?: number);
  reset(timestamp?: number | null): void;
  setPaused(paused: boolean): void;
  tick(timestamp: number): number;
}
