import type { Group } from 'three';

export type WizardAnimationState = 'idle' | 'move' | 'cast' | 'dash' | 'hurt' | 'death';
export type OneShotAnimation = 'cast' | 'dash' | 'hurt' | 'death';

export interface WizardRig {
  readonly root: Group;
  readonly torso: Group;
  readonly head: Group;
  readonly leftArm: Group;
  readonly rightArm: Group;
  readonly staff: Group;
}

export declare class AnimationController {
  readonly state: WizardAnimationState;
  readonly stateRemaining: number;
  constructor(rig: WizardRig);
  setLocomotion(moving: boolean): void;
  trigger(nextState: OneShotAnimation): boolean;
  reset(): void;
  update(deltaSeconds: number, worldTime: number): void;
}
