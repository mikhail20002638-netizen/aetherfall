import type { GameSignal, GameSnapshot, SignalListener, SnapshotListener } from '../types';

/** The only outbound channel from the simulation runtime to the React UI. */
export class GameBridge {
  constructor(
    private readonly onSnapshot: SnapshotListener,
    private readonly onSignal: SignalListener,
  ) {}

  readonly publishSnapshot = (snapshot: GameSnapshot): void => {
    const immutableChoices = Object.freeze(snapshot.upgradeChoices.map((choice) => Object.freeze({ ...choice })));
    const immutableUpgrades = Object.freeze({ ...snapshot.permanentUpgrades });
    const immutableCodex = Object.freeze([...snapshot.codexEntries]);
    const immutableStats = Object.freeze({ ...snapshot.stats });
    this.onSnapshot(Object.freeze({
      ...snapshot,
      upgradeChoices: immutableChoices,
      permanentUpgrades: immutableUpgrades,
      codexEntries: immutableCodex,
      stats: immutableStats,
    }));
  };

  readonly publishSignal = (signal: GameSignal): void => {
    this.onSignal(Object.freeze({ ...signal }));
  };
}
