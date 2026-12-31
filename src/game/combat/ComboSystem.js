const COMBO_TIMEOUT = 4.8;
const DECAY_PER_SECOND = 185;

const RANKS = Object.freeze([
  Object.freeze({ rank: 'D', threshold: 0, multiplier: 1 }),
  Object.freeze({ rank: 'C', threshold: 100, multiplier: 1.05 }),
  Object.freeze({ rank: 'B', threshold: 260, multiplier: 1.1 }),
  Object.freeze({ rank: 'A', threshold: 480, multiplier: 1.18 }),
  Object.freeze({ rank: 'S', threshold: 760, multiplier: 1.28 }),
  Object.freeze({ rank: 'SS', threshold: 1120, multiplier: 1.42 }),
  Object.freeze({ rank: 'SSS', threshold: 1580, multiplier: 1.6 }),
]);

export class ComboSystem {
  constructor() {
    this.score = 0;
    this.timeRemaining = 0;
    this.streak = 0;
    this.lastAction = 'none';
  }

  registerHit() {
    this.streak = Math.min(20, this.streak + 1);
    this.add(54 + Math.min(40, this.streak * 2), 'hit');
  }

  registerDodge() {
    this.streak = Math.min(20, this.streak + 1);
    this.add(72 + Math.min(40, this.streak * 2), 'dodge');
  }

  registerReaction() {
    this.streak = Math.min(20, this.streak + 2);
    this.add(118 + Math.min(60, this.streak * 3), 'reaction');
  }

  add(points, action) {
    this.score = Math.min(2200, this.score + points);
    this.timeRemaining = COMBO_TIMEOUT;
    this.lastAction = action;
  }

  update(deltaSeconds) {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0) return;
    if (this.timeRemaining > 0) {
      this.timeRemaining = Math.max(0, this.timeRemaining - deltaSeconds);
      return;
    }
    if (this.score <= 0) {
      this.score = 0;
      this.streak = 0;
      return;
    }
    this.score = Math.max(0, this.score - DECAY_PER_SECOND * deltaSeconds);
    if (this.score === 0) {
      this.streak = 0;
      this.lastAction = 'none';
    }
  }

  getSnapshot() {
    let current = RANKS[0];
    for (const entry of RANKS) {
      if (this.score >= entry.threshold) current = entry;
    }
    return {
      score: Math.floor(this.score),
      rank: current.rank,
      multiplier: current.multiplier,
      timeRemaining: this.timeRemaining,
      lastAction: this.lastAction,
    };
  }

  reset() {
    this.score = 0;
    this.timeRemaining = 0;
    this.streak = 0;
    this.lastAction = 'none';
  }
}
