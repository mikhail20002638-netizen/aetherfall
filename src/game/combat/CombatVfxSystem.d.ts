import type * as THREE from 'three';
import type { MageElementId } from './MageClassCatalog.js';
export declare class CombatVfxSystem {
  constructor(scene: THREE.Scene, capacity?: number, lightningCapacity?: number, trailCapacity?: number);
  spawnImpact(position: THREE.Vector3, element: MageElementId, intensity?: number): boolean;
  spawnTrail(position: THREE.Vector3, element: MageElementId): boolean;
  spawnLightning(from: THREE.Vector3, to: THREE.Vector3, element?: MageElementId): boolean;
  clear(): void;
  update(deltaSeconds: number, worldTime: number): void;
  dispose(): void;
}
