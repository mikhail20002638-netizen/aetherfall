import type { GameSignal, GameSnapshot, SignalListener, SnapshotListener } from '../types';

/** The only outbound channel from the simulation runtime to the React UI. */
export class GameBridge {
  constructor(
    private readonly onSnapshot: SnapshotListener,
    private readonly onSignal: SignalListener,
  ) {}

  readonly publishSnapshot = (snapshot: GameSnapshot): void => {
    const immutableChoices = Object.freeze(snapshot.upgradeChoices.map((choice) => Object.freeze({ ...choice })));
    this.onSnapshot(Object.freeze({ ...snapshot, upgradeChoices: immutableChoices }));
  };

  readonly publishSignal = (signal: GameSignal): void => {
    this.onSignal(Object.freeze({ ...signal }));
  };
}
