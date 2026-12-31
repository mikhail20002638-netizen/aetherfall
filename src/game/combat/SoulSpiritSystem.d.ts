import type * as THREE from 'three';
export interface SoulSpiritTarget {
  group: THREE.Group;
}
export declare class SoulSpiritSystem {
  constructor(scene: THREE.Scene, count?: number);
  update<T extends SoulSpiritTarget>(
    deltaSeconds: number,
    worldTime: number,
    ownerPosition: THREE.Vector3,
    targets: readonly T[],
    enabled: boolean,
    onAttack: (target: T, origin: THREE.Vector3) => boolean | void,
  ): void;
  clear(): void;
  dispose(): void;
}
