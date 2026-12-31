const FORWARD_CODES = ['KeyW', 'ArrowUp'];
const BACK_CODES = ['KeyS', 'ArrowDown'];
const LEFT_CODES = ['KeyA', 'ArrowLeft'];
const RIGHT_CODES = ['KeyD', 'ArrowRight'];
const GAMEPAD_DEADZONE = 0.18;

function deadzone(value) {
  if (!Number.isFinite(value) || Math.abs(value) <= GAMEPAD_DEADZONE) return 0;
  const normalized = (Math.abs(value) - GAMEPAD_DEADZONE) / (1 - GAMEPAD_DEADZONE);
  return Math.sign(value) * normalized;
}

function isSequence(value) {
  return value !== null && value !== undefined && typeof value.length === 'number';
}

export class InputSystem {
  constructor() {
    this.pressedCodes = new Set();
    this.dashRequested = false;
    this.castRequested = false;
    this.novaRequested = false;
    this.rewindRequested = false;
    this.previousGamepadButtons = new Array(16).fill(false);
    this.gamepadConnected = false;
  }

  keyDown(code, repeat = false) {
    if (code === 'ShiftLeft' || code === 'ShiftRight') {
      if (!repeat) this.dashRequested = true;
      return;
    }
    if (FORWARD_CODES.includes(code) || BACK_CODES.includes(code) ||
        LEFT_CODES.includes(code) || RIGHT_CODES.includes(code)) {
      this.pressedCodes.add(code);
    }
  }

  keyUp(code) {
    this.pressedCodes.delete(code);
  }

  readGamepad(gamepad, out) {
    out.x = 0;
    out.z = 0;
    out.aimX = 0;
    out.aimZ = 0;
    if (!gamepad || !isSequence(gamepad.axes) || !isSequence(gamepad.buttons)) {
      if (this.gamepadConnected) this.previousGamepadButtons.fill(false);
      this.gamepadConnected = false;
      return false;
    }

    this.gamepadConnected = true;
    out.x = deadzone(gamepad.axes[0] ?? 0);
    out.z = deadzone(gamepad.axes[1] ?? 0);
    out.aimX = deadzone(gamepad.axes[2] ?? 0);
    out.aimZ = deadzone(gamepad.axes[3] ?? 0);

    for (let index = 0; index < 4; index += 1) {
      const current = gamepad.buttons[index]?.pressed === true;
      const wasPressed = this.previousGamepadButtons[index] === true;
      this.previousGamepadButtons[index] = current;
      if (!current || wasPressed) continue;
      if (index === 0) this.castRequested = true;
      else if (index === 1) this.novaRequested = true;
      else if (index === 2) this.dashRequested = true;
      else if (index === 3) this.rewindRequested = true;
    }
    for (let index = 4; index < this.previousGamepadButtons.length; index += 1) {
      this.previousGamepadButtons[index] = gamepad.buttons[index]?.pressed === true;
    }
    return true;
  }

  clear() {
    this.pressedCodes.clear();
    this.dashRequested = false;
    this.castRequested = false;
    this.novaRequested = false;
    this.rewindRequested = false;
  }

  consumeDashRequest() {
    const requested = this.dashRequested;
    this.dashRequested = false;
    return requested;
  }

  consumeCastRequest() {
    const requested = this.castRequested;
    this.castRequested = false;
    return requested;
  }

  consumeNovaRequest() {
    const requested = this.novaRequested;
    this.novaRequested = false;
    return requested;
  }

  consumeRewindRequest() {
    const requested = this.rewindRequested;
    this.rewindRequested = false;
    return requested;
  }

  readMovement(out, gamepad = null) {
    out.x = gamepad?.x ?? 0;
    out.z = gamepad?.z ?? 0;
    if (this.pressedCodes.has('KeyW') || this.pressedCodes.has('ArrowUp')) out.z -= 1;
    if (this.pressedCodes.has('KeyS') || this.pressedCodes.has('ArrowDown')) out.z += 1;
    if (this.pressedCodes.has('KeyA') || this.pressedCodes.has('ArrowLeft')) out.x -= 1;
    if (this.pressedCodes.has('KeyD') || this.pressedCodes.has('ArrowRight')) out.x += 1;
    const lengthSq = out.x * out.x + out.z * out.z;
    if (lengthSq > 1) {
      const inverseLength = 1 / Math.sqrt(lengthSq);
      out.x *= inverseLength;
      out.z *= inverseLength;
    }
    return out;
  }
}
