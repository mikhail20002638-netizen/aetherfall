export declare class AudioManager {
  constructor(contextFactory?: () => AudioContext);
  readonly enabled: boolean;
  setEnabled(enabled: boolean): void;
  playTone(frequency: number, duration: number, waveform?: OscillatorType): boolean;
  dispose(): void;
}
