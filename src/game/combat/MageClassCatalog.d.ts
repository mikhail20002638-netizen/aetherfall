export type MageClassId = 'pyromancer' | 'frost-lord' | 'storm-archmage' | 'bone-reaper' | 'chronomancer';
export type MageElementId = 'fire' | 'frost' | 'storm' | 'void' | 'time';
export interface MageClassDefinition {
  readonly id: MageClassId;
  readonly name: string;
  readonly title: string;
  readonly element: MageElementId;
  readonly novaElement: MageElementId;
  readonly role: string;
  readonly description: string;
  readonly damageMultiplier: number;
  readonly cooldownMultiplier: number;
  readonly healthBonus: number;
  readonly manaBonus: number;
  readonly manaRegenerationMultiplier: number;
  readonly moveSpeedMultiplier: number;
  readonly lifeSteal: number;
  readonly chainTargets: number;
  readonly chainDamageMultiplier: number;
  readonly special: 'heat' | 'freeze' | 'chain' | 'drain' | 'rewind';
}
export declare const MAGE_CLASSES: readonly MageClassDefinition[];
export declare const MAGE_CLASS_BY_ID: Readonly<Record<MageClassId, MageClassDefinition>>;
export declare const DEFAULT_MAGE_CLASS: MageClassId;
export declare function getMageClass(classId: MageClassId): MageClassDefinition;
