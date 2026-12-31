import type { GameSignal, GameSnapshot, SignalListener, SnapshotListener } from '../types';

/** The only outbound channel from the simulation runtime to the React UI. */
export class GameBridge {
  constructor(
    private readonly onSnapshot: SnapshotListener,
    private readonly onSignal: SignalListener,
  ) {}

  readonly publishSnapshot = (snapshot: GameSnapshot): void => {
    const immutableChoices = Object.freeze(snapshot.upgradeChoices.map((choice) => Object.freeze({ ...choice })));
    const immutableCombat = Object.freeze({
      ...snapshot.combat,
      combo: Object.freeze({ ...snapshot.combat.combo }),
      boltRunes: Object.freeze([...snapshot.combat.boltRunes]),
      novaRunes: Object.freeze([...snapshot.combat.novaRunes]),
    });
    const immutableMeta = Object.freeze({
      ...snapshot.meta,
      settings: Object.freeze({ ...snapshot.meta.settings }),
      upgrades: Object.freeze(snapshot.meta.upgrades.map((upgrade) => Object.freeze({ ...upgrade }))),
      codex: Object.freeze(snapshot.meta.codex.map((entry) => Object.freeze({ ...entry }))),
      achievements: Object.freeze(snapshot.meta.achievements.map((achievement) => Object.freeze({ ...achievement }))),
    });
    this.onSnapshot(Object.freeze({
      ...snapshot,
      upgradeChoices: immutableChoices,
      combat: immutableCombat,
      meta: immutableMeta,
    }));
  };

  readonly publishSignal = (signal: GameSignal): void => {
    this.onSignal(Object.freeze({ ...signal }));
  };
}
