const ALLOWED_TRANSITIONS = Object.freeze({
  menu: Object.freeze(['playing']),
  playing: Object.freeze(['paused', 'upgrade', 'game-over']),
  paused: Object.freeze(['playing', 'game-over']),
  upgrade: Object.freeze(['playing', 'game-over']),
  'game-over': Object.freeze(['playing', 'menu']),
});

export class GameStateMachine {
  constructor(initialPhase = 'menu') {
    if (!Object.hasOwn(ALLOWED_TRANSITIONS, initialPhase)) throw new TypeError('Unknown game phase');
    this.phase = initialPhase;
  }

  transition(nextPhase) {
    if (!Object.hasOwn(ALLOWED_TRANSITIONS, nextPhase)) throw new TypeError('Unknown game phase');
    if (nextPhase === this.phase) return this.phase;
    if (!ALLOWED_TRANSITIONS[this.phase].includes(nextPhase)) {
      throw new Error(`Invalid game phase transition: ${this.phase} -> ${nextPhase}`);
    }
    this.phase = nextPhase;
    return this.phase;
  }
}
