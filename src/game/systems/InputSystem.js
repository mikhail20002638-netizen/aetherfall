const FORWARD_CODES = ['KeyW', 'ArrowUp'];
const BACK_CODES = ['KeyS', 'ArrowDown'];
const LEFT_CODES = ['KeyA', 'ArrowLeft'];
const RIGHT_CODES = ['KeyD', 'ArrowRight'];

export class InputSystem {
  constructor() {
    this.pressedCodes = new Set();
    this.dashRequested = false;
  }

  keyDown(code, repeat = false) {
    if (code === 'ShiftLeft' || code === 'ShiftRight') {
      if (!repeat) this.dashRequested = true;
      return;
    }
    if (
      FORWARD_CODES.includes(code) ||
      BACK_CODES.includes(code) ||
      LEFT_CODES.includes(code) ||
      RIGHT_CODES.includes(code)
    ) {
      this.pressedCodes.add(code);
    }
  }

  keyUp(code) {
    this.pressedCodes.delete(code);
  }

  clear() {
    this.pressedCodes.clear();
    this.dashRequested = false;
  }

  consumeDashRequest() {
    const requested = this.dashRequested;
    this.dashRequested = false;
    return requested;
  }

  readMovement(out) {
    out.x = 0;
    out.z = 0;
    if (FORWARD_CODES.some((code) => this.pressedCodes.has(code))) out.z -= 1;
    if (BACK_CODES.some((code) => this.pressedCodes.has(code))) out.z += 1;
    if (LEFT_CODES.some((code) => this.pressedCodes.has(code))) out.x -= 1;
    if (RIGHT_CODES.some((code) => this.pressedCodes.has(code))) out.x += 1;
    const lengthSq = out.x * out.x + out.z * out.z;
    if (lengthSq > 1) {
      const inverseLength = 1 / Math.sqrt(lengthSq);
      out.x *= inverseLength;
      out.z *= inverseLength;
    }
    return out;
  }
}
