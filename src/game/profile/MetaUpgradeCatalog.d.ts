export type MetaUpgradeId = 'vitality' | 'reservoir' | 'flow';

export interface MetaUpgradeDefinition {
  readonly id: MetaUpgradeId;
  readonly name: string;
  readonly description: string;
  readonly effectLabel: string;
  readonly baseCost: number;
  readonly costStep: number;
  readonly maxLevel: number;
}

export type PermanentUpgradeLevels = Record<MetaUpgradeId, number>;

export declare const META_UPGRADE_CATALOG: readonly Readonly<MetaUpgradeDefinition>[];
