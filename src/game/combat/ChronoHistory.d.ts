export interface ChronoSample {
  time: number;
  x: number;
  z: number;
  health: number;
}
export declare class ChronoHistory {
  constructor(capacity?: number, sampleInterval?: number);
  record(time: number, x: number, z: number, health: number): boolean;
  getAvailableSeconds(currentTime: number): number;
  read(secondsAgo: number, currentTime: number, out: ChronoSample): boolean;
  clear(): void;
}
