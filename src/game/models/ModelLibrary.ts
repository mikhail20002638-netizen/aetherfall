import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';

export type ModelAnimationState = 'idle' | 'run' | 'attack' | 'cast' | 'hit' | 'death';

const ANIMATION_ALIASES: Record<ModelAnimationState, readonly string[]> = {
  idle: ['idle', 'stand', 'breath'],
  run: ['run', 'walk', 'move'],
  attack: ['attack', 'melee', 'strike'],
  cast: ['cast', 'spell', 'magic'],
  hit: ['hit', 'hurt', 'damage'],
  death: ['death', 'die', 'fall'],
};

export interface ModelInstance {
  readonly root: THREE.Object3D;
  readonly mixer: THREE.AnimationMixer;
  readonly clips: THREE.AnimationClip[];
  play(state: ModelAnimationState, fadeSeconds?: number): boolean;
  update(deltaSeconds: number): void;
  attachToSocket(socketName: string, object: THREE.Object3D): boolean;
  dispose(): void;
}

export class ModelLibrary {
  private readonly loader = new GLTFLoader();
  private readonly loaded = new Set<ModelInstance>();

  async load(url: string, targetHeight = 2.8): Promise<ModelInstance> {
    let source: GLTF;
    try {
      source = await this.loader.loadAsync(url);
    } catch (error) {
      throw new Error('Не удалось загрузить модель ' + url + ': ' + (error instanceof Error ? error.message : String(error)));
    }

    const root = cloneSkeleton(source.scene);
    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.castShadow = true;
      object.receiveShadow = true;
      if (object.material) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) material.needsUpdate = true;
      }
    });

    root.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    const center = bounds.getCenter(new THREE.Vector3());
    bounds.getSize(size);
    const rawHeight = Math.max(0.001, size.y);
    const scale = THREE.MathUtils.clamp(targetHeight / rawHeight, 0.001, 100);
    root.scale.setScalar(scale);
    root.position.set(
      -center.x * scale,
      -bounds.min.y * scale,
      -center.z * scale,
    );
    root.updateMatrixWorld(true);

    const mixer = new THREE.AnimationMixer(root);
    const clips = source.animations.slice();
    const actions = new Map<ModelAnimationState, THREE.AnimationAction>();
    for (const [state, aliases] of Object.entries(ANIMATION_ALIASES) as [ModelAnimationState, readonly string[]][]) {
      const match = clips.find((clip) => aliases.some((alias) => clip.name.toLowerCase().includes(alias)));
      if (match) actions.set(state, mixer.clipAction(match));
    }

    let current: THREE.AnimationAction | null = null;
    const instance: ModelInstance = {
      root,
      mixer,
      clips,
      play: (state, fadeSeconds = 0.18) => {
        const next = actions.get(state);
        if (!next) return false;
        if (current === next) return true;
        next.reset();
        next.enabled = true;
        next.setEffectiveTimeScale(1);
        next.setEffectiveWeight(1);
        next.setLoop(state === 'death' ? THREE.LoopOnce : THREE.LoopRepeat, state === 'death' ? 1 : Infinity);
        next.clampWhenFinished = state === 'death';
        if (current) next.crossFadeFrom(current, fadeSeconds, true);
        next.play();
        current = next;
        return true;
      },
      update: (deltaSeconds) => {
        if (Number.isFinite(deltaSeconds) && deltaSeconds > 0) mixer.update(Math.min(deltaSeconds, 0.05));
      },
      attachToSocket: (socketName, object) => {
        const exact = root.getObjectByName(socketName);
        if (exact) {
          exact.add(object);
          return true;
        }
        const pending: THREE.Object3D[] = [root];
        while (pending.length > 0) {
          const node = pending.pop();
          if (!node) continue;
          if (node.name.toLowerCase() === socketName.toLowerCase()) {
            node.add(object);
            return true;
          }
          for (const child of node.children) pending.push(child);
        }
        return false;
      },
      dispose: () => {
        mixer.stopAllAction();
        mixer.uncacheRoot(root);
        const geometries = new Set<THREE.BufferGeometry>();
        const materials = new Set<THREE.Material>();
        const textures = new Set<THREE.Texture>();
        root.traverse((object) => {
          if (!(object instanceof THREE.Mesh)) return;
          geometries.add(object.geometry);
          const meshMaterials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of meshMaterials) {
            materials.add(material);
            for (const value of Object.values(material)) {
              if (value instanceof THREE.Texture) textures.add(value);
            }
          }
        });
        root.removeFromParent();
        for (const texture of textures) texture.dispose();
        for (const material of materials) material.dispose();
        for (const geometry of geometries) geometry.dispose();
        this.loaded.delete(instance);
      },
    };
    this.loaded.add(instance);
    instance.play('idle', 0);
    return instance;
  }

  dispose(): void {
    for (const instance of [...this.loaded]) instance.dispose();
    this.loaded.clear();
  }
}
