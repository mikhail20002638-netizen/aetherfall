import type { SimulationClock } from './SimulationClock.js';

export declare class GameLoop {
  constructor(
    update: (deltaSeconds: number) => void,
    render: () => void,
    clock?: SimulationClock,
    requestFrame?: (callback: (timestamp: number) => void) => number,
    cancelFrame?: (id: number) => void,
  );
  start(): void;
  setPaused(paused: boolean): void;
  stop(): void;
}
