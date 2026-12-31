import { GameEngine } from './GameEngine';
import { GameBridge } from './runtime/GameBridge';
import type { SignalListener, SnapshotListener } from './types';
import type { UpgradeId } from './progression/UpgradeCatalog.js';
import type { MetaUpgradeId } from './profile/MetaUpgradeCatalog.js';
import type { MetaPurchaseResult } from './profile/MetaProgressionSystem.js';

/**
 * Public runtime facade. React receives events and immutable snapshots only;
 * Three.js objects and simulation systems stay behind this boundary.
 */
export class GameRuntime {
  private readonly engine: GameEngine;

  constructor(host: HTMLElement, onSnapshot: SnapshotListener, onSignal: SignalListener) {
    const bridge = new GameBridge(onSnapshot, onSignal);
    this.engine = new GameEngine(host, bridge.publishSnapshot, bridge.publishSignal);
  }

  start(): void {
    this.engine.start();
  }

  togglePause(): void {
    this.engine.togglePause();
  }

  restart(): void {
    this.engine.restart();
  }

  chooseUpgrade(upgradeId: UpgradeId): void {
    this.engine.chooseUpgrade(upgradeId);
  }

  purchaseMetaUpgrade(upgradeId: MetaUpgradeId): MetaPurchaseResult | null {
    return this.engine.purchaseMetaUpgrade(upgradeId);
  }

  setSoundEnabled(enabled: boolean): void {
    this.engine.setSoundEnabled(enabled);
  }

  dispose(): void {
    this.engine.dispose();
  }
}
