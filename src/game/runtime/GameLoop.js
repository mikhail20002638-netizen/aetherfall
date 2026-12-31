import { SimulationClock } from './SimulationClock.js';

export class GameLoop {
  constructor(update, render, clock = new SimulationClock(), requestFrame, cancelFrame) {
    if (typeof update !== 'function' || typeof render !== 'function') {
      throw new TypeError('GameLoop requires update and render callbacks');
    }
    this.update = update;
    this.render = render;
    this.clock = clock;
    this.requestFrame = requestFrame ?? ((callback) => globalThis.requestAnimationFrame(callback));
    this.cancelFrame = cancelFrame ?? ((id) => globalThis.cancelAnimationFrame(id));
    this.running = false;
    this.frameId = null;
    this.handleFrame = (timestamp) => {
      if (!this.running) return;
      const delta = this.clock.tick(timestamp);
      if (delta > 0) this.update(delta);
      this.render();
      if (this.running) this.frameId = this.requestFrame(this.handleFrame);
    };
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.clock.reset();
    this.frameId = this.requestFrame(this.handleFrame);
  }

  setPaused(paused) {
    this.clock.setPaused(paused);
  }

  stop() {
    if (!this.running) return;
    this.running = false;
    if (this.frameId !== null) this.cancelFrame(this.frameId);
    this.frameId = null;
  }
}
