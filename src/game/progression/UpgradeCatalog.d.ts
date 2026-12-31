export type UpgradeId =
  | 'vitality'
  | 'aether-reservoir'
  | 'flow'
  | 'spell-power'
  | 'nova-core'
  | 'swift-casting'
  | 'fleetfoot'
  | 'arcane-bounty';

export interface UpgradeDefinition {
  readonly id: UpgradeId;
  readonly name: string;
  readonly description: string;
  readonly maxStacks: number;
}

export declare const UPGRADE_CATALOG: readonly Readonly<UpgradeDefinition>[];
