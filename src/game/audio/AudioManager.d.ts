export declare class AudioManager {
  constructor(contextFactory?: () => AudioContext);
  readonly enabled: boolean;
  readonly volume: number;
  setVolume(volume: number): void;
  setEnabled(enabled: boolean): void;
  playTone(frequency: number, duration: number, waveform?: OscillatorType): boolean;
  dispose(): void;
}
