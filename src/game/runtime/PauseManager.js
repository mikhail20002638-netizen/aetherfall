export class PauseManager {
  constructor(onChange, initialPaused = false) {
    if (typeof onChange !== 'function') throw new TypeError('PauseManager requires an onChange callback');
    this.onChange = onChange;
    this.paused = Boolean(initialPaused);
  }

  setPaused(paused) {
    const nextPaused = Boolean(paused);
    if (nextPaused === this.paused) return false;
    this.paused = nextPaused;
    this.onChange(nextPaused);
    return true;
  }
}
