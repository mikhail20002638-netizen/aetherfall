import { GameEngine } from './GameEngine';
import { GameBridge } from './runtime/GameBridge';
import type { SignalListener, SnapshotListener } from './types';
import type { UpgradeId } from './progression/UpgradeCatalog.js';
import type { MetaUpgradeId, QualityLevel } from './types';
import type { MageClassId } from './combat/MageClassCatalog.js';
import type { RuneId, SpellSlotId } from './combat/RuneCatalog.js';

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

  returnToMenu(): void {
    this.engine.returnToMenu();
  }

  chooseUpgrade(upgradeId: UpgradeId): void {
    this.engine.chooseUpgrade(upgradeId);
  }

  purchaseMetaUpgrade(upgradeId: MetaUpgradeId): void {
    this.engine.purchaseMetaUpgrade(upgradeId);
  }

  selectMageClass(classId: MageClassId): void {
    this.engine.selectMageClass(classId);
  }

  toggleRune(slot: SpellSlotId, runeId: RuneId): void {
    this.engine.toggleRune(slot, runeId);
  }

  setQuality(quality: QualityLevel): void {
    this.engine.setQuality(quality);
  }

  setVolume(volume: number): void {
    this.engine.setVolume(volume);
  }

  setSoundEnabled(enabled: boolean): void {
    this.engine.setSoundEnabled(enabled);
  }

  dispose(): void {
    this.engine.dispose();
  }
}
