export declare class PauseManager {
  readonly paused: boolean;
  constructor(onChange: (paused: boolean) => void, initialPaused?: boolean);
  setPaused(paused: boolean): boolean;
}
