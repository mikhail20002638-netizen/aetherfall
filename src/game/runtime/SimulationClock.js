export class SimulationClock {
  constructor(maxDeltaSeconds = 0.05) {
    if (!Number.isFinite(maxDeltaSeconds) || maxDeltaSeconds <= 0) {
      throw new RangeError('maxDeltaSeconds must be a positive finite number');
    }
    this.maxDeltaSeconds = maxDeltaSeconds;
    this.lastTimestamp = null;
    this.paused = false;
  }

  reset(timestamp = null) {
    this.lastTimestamp = timestamp;
  }

  setPaused(paused) {
    if (this.paused === paused) return;
    this.paused = paused;
    this.lastTimestamp = null;
  }

  tick(timestamp) {
    if (!Number.isFinite(timestamp)) {
      throw new TypeError('Frame timestamp must be finite');
    }
    if (this.paused) {
      this.lastTimestamp = timestamp;
      return 0;
    }
    if (this.lastTimestamp === null) {
      this.lastTimestamp = timestamp;
      return 0;
    }
    const rawDelta = Math.max(0, (timestamp - this.lastTimestamp) / 1000);
    this.lastTimestamp = timestamp;
    return Math.min(rawDelta, this.maxDeltaSeconds);
  }
}
