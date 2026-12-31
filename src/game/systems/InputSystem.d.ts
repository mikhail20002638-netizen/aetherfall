export interface MovementInput {
  x: number;
  z: number;
}

export declare class InputSystem {
  constructor();
  keyDown(code: string, repeat?: boolean): void;
  keyUp(code: string): void;
  clear(): void;
  consumeDashRequest(): boolean;
  readMovement<T extends MovementInput>(out: T): T;
}
