const ONE_SHOT_DURATION = Object.freeze({
  cast: 0.42,
  dash: 0.24,
  hurt: 0.34,
  death: Number.POSITIVE_INFINITY,
});

const PRIORITY = Object.freeze({
  idle: 0,
  move: 1,
  cast: 2,
  dash: 3,
  hurt: 4,
  death: 5,
});

function blend(current, target, amount) {
  return current + (target - current) * amount;
}

/**
 * Procedural animator for the mage's visual rig. Simulation position and
 * collision radius remain owned by GameEngine; this class only poses meshes.
 */
export class AnimationController {
  constructor(rig) {
    if (!rig || !rig.root || !rig.torso || !rig.head || !rig.leftArm || !rig.rightArm || !rig.staff) {
      throw new TypeError('AnimationController requires a complete wizard rig');
    }
    this.rig = rig;
    this.state = 'idle';
    this.stateRemaining = 0;
    this.moving = false;
  }

  setLocomotion(moving) {
    this.moving = Boolean(moving);
    if (this.state === 'idle' || this.state === 'move') {
      this.state = this.moving ? 'move' : 'idle';
    }
  }

  trigger(nextState) {
    if (!Object.hasOwn(ONE_SHOT_DURATION, nextState)) {
      throw new TypeError('Unknown one-shot animation state');
    }
    if (this.state === 'death') return false;
    if (PRIORITY[nextState] < PRIORITY[this.state] && this.stateRemaining > 0) return false;
    this.state = nextState;
    this.stateRemaining = ONE_SHOT_DURATION[nextState];
    return true;
  }

  reset() {
    this.state = 'idle';
    this.stateRemaining = 0;
    this.moving = false;
    this.rig.torso.position.y = 0;
    this.rig.torso.rotation.x = 0;
    this.rig.torso.rotation.z = 0;
    this.rig.head.rotation.x = 0;
    this.rig.head.rotation.z = 0;
    this.rig.leftArm.rotation.x = 0;
    this.rig.leftArm.rotation.z = -0.08;
    this.rig.rightArm.rotation.x = 0;
    this.rig.rightArm.rotation.z = 0.1;
    this.rig.staff.rotation.x = 0;
    this.rig.staff.rotation.z = -0.13;
  }

  update(deltaSeconds, worldTime) {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0 || !Number.isFinite(worldTime)) {
      throw new TypeError('Animation time values must be finite and delta must be non-negative');
    }

    if (this.stateRemaining > 0 && this.state !== 'death') {
      this.stateRemaining = Math.max(0, this.stateRemaining - deltaSeconds);
      if (this.stateRemaining === 0) this.state = this.moving ? 'move' : 'idle';
    }

    let torsoX = 0;
    let torsoZ = 0;
    let torsoY = Math.sin(worldTime * 2.2) * 0.018;
    let headX = 0;
    let headZ = Math.sin(worldTime * 1.4) * 0.025;
    let leftArmX = 0;
    let leftArmZ = -0.08;
    let rightArmX = 0;
    let rightArmZ = 0.1;
    let staffX = 0;
    let staffZ = -0.13;

    if (this.state === 'move') {
      const stride = Math.sin(worldTime * 9.5);
      torsoX = 0.075;
      torsoY = 0.035 + Math.abs(stride) * 0.022;
      leftArmX = stride * 0.34;
      rightArmX = -stride * 0.22;
      leftArmZ = -0.08 - stride * 0.045;
      rightArmZ = 0.1 + stride * 0.035;
      staffX = -0.05;
      headX = -0.025;
    } else if (this.state === 'cast') {
      const pulse = Math.sin(Math.min(1, this.stateRemaining / 0.42) * Math.PI);
      torsoX = -0.13;
      torsoY = 0.035 + pulse * 0.045;
      leftArmX = -0.62;
      leftArmZ = -0.34;
      rightArmX = -0.42;
      rightArmZ = 0.42;
      staffX = -0.72 - pulse * 0.12;
      staffZ = -0.38;
      headX = -0.08;
    } else if (this.state === 'dash') {
      torsoX = 0.48;
      torsoY = -0.015;
      leftArmX = 0.72;
      leftArmZ = -0.42;
      rightArmX = 0.62;
      rightArmZ = 0.48;
      staffX = 0.72;
      staffZ = -0.48;
      headX = 0.18;
    } else if (this.state === 'hurt') {
      torsoX = 0.26;
      torsoZ = -0.2;
      torsoY = 0.025;
      leftArmX = -0.55;
      leftArmZ = -0.55;
      rightArmX = -0.35;
      rightArmZ = 0.48;
      staffX = -0.3;
      staffZ = 0.5;
      headX = 0.16;
    } else if (this.state === 'death') {
      torsoX = 0.88;
      torsoZ = 0.22;
      torsoY = -0.18;
      leftArmX = 1.1;
      leftArmZ = -0.8;
      rightArmX = 0.85;
      rightArmZ = 0.8;
      staffX = 0.9;
      staffZ = 0.55;
      headX = 0.3;
    }

    const amount = 1 - Math.exp(-deltaSeconds * 13);
    const torso = this.rig.torso;
    const head = this.rig.head;
    const leftArm = this.rig.leftArm;
    const rightArm = this.rig.rightArm;
    const staff = this.rig.staff;

    torso.position.y = blend(torso.position.y, torsoY, amount);
    torso.rotation.x = blend(torso.rotation.x, torsoX, amount);
    torso.rotation.z = blend(torso.rotation.z, torsoZ, amount);
    head.rotation.x = blend(head.rotation.x, headX, amount);
    head.rotation.z = blend(head.rotation.z, headZ, amount);
    leftArm.rotation.x = blend(leftArm.rotation.x, leftArmX, amount);
    leftArm.rotation.z = blend(leftArm.rotation.z, leftArmZ, amount);
    rightArm.rotation.x = blend(rightArm.rotation.x, rightArmX, amount);
    rightArm.rotation.z = blend(rightArm.rotation.z, rightArmZ, amount);
    staff.rotation.x = blend(staff.rotation.x, staffX, amount);
    staff.rotation.z = blend(staff.rotation.z, staffZ, amount);
  }
}
