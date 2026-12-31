export interface MovementInput {
  x: number;
  z: number;
}

export interface GamepadInput extends MovementInput {
  aimX: number;
  aimZ: number;
}

export interface GamepadLike {
  axes: ArrayLike<number>;
  buttons: ArrayLike<{ pressed: boolean }>;
}

export declare class InputSystem {
  constructor();
  keyDown(code: string, repeat?: boolean): void;
  keyUp(code: string): void;
  readGamepad(gamepad: GamepadLike | null, out: GamepadInput): boolean;
  clear(): void;
  consumeDashRequest(): boolean;
  consumeCastRequest(): boolean;
  consumeNovaRequest(): boolean;
  consumeRewindRequest(): boolean;
  readMovement<T extends MovementInput>(out: T, gamepad?: MovementInput | null): T;
}
