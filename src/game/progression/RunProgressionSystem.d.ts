import type { UpgradeDefinition, UpgradeId } from './UpgradeCatalog.js';

export interface ProgressionSnapshot {
  level: number;
  experience: number;
  experienceToNext: number;
  upgradeChoices: Array<Pick<UpgradeDefinition, 'id' | 'name' | 'description'>>;
}

export declare class RunProgressionSystem {
  readonly level: number;
  readonly experience: number;
  readonly experienceToNext: number;
  readonly pendingLevelUps: number;
  readonly experienceGainMultiplier: number;
  constructor(upgradeCatalog: readonly Readonly<UpgradeDefinition>[], random?: () => number);
  reset(): void;
  gainExperience(amount: number): number;
  choose(upgradeId: UpgradeId): Readonly<UpgradeDefinition> | null;
  getChoices(): ProgressionSnapshot['upgradeChoices'];
  getSnapshot(): ProgressionSnapshot;
  getStackCount(upgradeId: UpgradeId): number;
}
