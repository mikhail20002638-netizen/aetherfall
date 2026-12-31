import test from 'node:test';
import assert from 'node:assert/strict';
import { SimulationClock } from '../src/game/runtime/SimulationClock.js';
import { GameLoop } from '../src/game/runtime/GameLoop.js';
import { PauseManager } from '../src/game/runtime/PauseManager.js';
import { GameStateMachine } from '../src/game/runtime/GameStateMachine.js';
import { CollisionSystem } from '../src/game/systems/CollisionSystem.js';
import { MovementSystem } from '../src/game/systems/MovementSystem.js';
import { InputSystem } from '../src/game/systems/InputSystem.js';
import { AnimationController } from '../src/game/animation/AnimationController.js';

test('SimulationClock starts at zero and clamps large frame deltas', () => {
  const clock = new SimulationClock(0.05);
  assert.equal(clock.tick(1000), 0);
  assert.ok(Math.abs(clock.tick(1020) - 0.02) < 1e-9);
  assert.equal(clock.tick(1120), 0.05);
});

test('SimulationClock does not create negative time when timestamps move backwards', () => {
  const clock = new SimulationClock();
  clock.tick(2000);
  assert.equal(clock.tick(1900), 0);
  assert.ok(Math.abs(clock.tick(1916) - 0.016) < 1e-9);
});

test('SimulationClock freezes and resets its baseline across pause', () => {
  const clock = new SimulationClock();
  clock.tick(100);
  clock.setPaused(true);
  assert.equal(clock.tick(15000), 0);
  clock.setPaused(false);
  assert.equal(clock.tick(30000), 0);
  assert.ok(Math.abs(clock.tick(30016) - 0.016) < 1e-9);
});

test('GameLoop bounds updates, renders while paused, and stops cleanly', () => {
  let nextId = 0;
  const frames = new Map();
  const updates = [];
  let renders = 0;
  const requestFrame = (callback) => {
    const id = ++nextId;
    frames.set(id, callback);
    return id;
  };
  const cancelFrame = (id) => frames.delete(id);
  const step = (timestamp) => {
    const entry = frames.entries().next().value;
    assert.ok(entry, 'expected a scheduled frame');
    frames.delete(entry[0]);
    entry[1](timestamp);
  };

  const loop = new GameLoop(
    (delta) => updates.push(delta),
    () => { renders += 1; },
    new SimulationClock(0.05),
    requestFrame,
    cancelFrame,
  );
  loop.start();
  loop.start();
  step(1000);
  step(1016);
  assert.equal(updates.length, 1);
  assert.ok(Math.abs(updates[0] - 0.016) < 1e-9);

  loop.setPaused(true);
  step(5000);
  assert.equal(updates.length, 1);
  assert.equal(renders, 3);

  loop.setPaused(false);
  step(9000);
  step(9016);
  assert.equal(updates.length, 2);
  assert.ok(Math.abs(updates[1] - 0.016) < 1e-9);

  loop.stop();
  assert.equal(frames.size, 0);
});

test('PauseManager only publishes actual state changes', () => {
  const changes = [];
  const pause = new PauseManager((value) => changes.push(value), true);
  assert.equal(pause.setPaused(true), false);
  assert.equal(pause.setPaused(false), true);
  assert.equal(pause.setPaused(false), false);
  assert.deepEqual(changes, [false]);
});

test('GameStateMachine permits only supported run transitions', () => {
  const state = new GameStateMachine();
  assert.equal(state.transition('playing'), 'playing');
  assert.equal(state.transition('paused'), 'paused');
  assert.equal(state.transition('playing'), 'playing');
  assert.equal(state.transition('game-over'), 'game-over');
  assert.equal(state.transition('playing'), 'playing');
  assert.equal(state.transition('game-over'), 'game-over');
  assert.throws(() => state.transition('paused'), /Invalid game phase transition/);
});


test('CollisionSystem stops fast circle movement before a pillar', () => {
  const collision = new CollisionSystem(10, [{ x: 0, z: 0, radius: 1 }]);
  const position = { x: 0, z: 0 };
  collision.moveCircle(-3, 0, 6, 0, 0.5, position);
  assert.ok(position.x < -1.5);
  assert.ok(position.x > -1.6);
  assert.ok(Math.abs(position.z) < 1e-6);
});

test('CollisionSystem slides along a pillar instead of getting stuck', () => {
  const collision = new CollisionSystem(10, [{ x: 0, z: 0, radius: 1 }]);
  const position = { x: 0, z: 0 };
  collision.moveCircle(-3, 0, 6, 2, 0.5, position);
  assert.ok(Math.hypot(position.x, position.z) >= 1.515);
  assert.ok(position.z > 1);
});

test('CollisionSystem keeps the whole player circle inside the arena boundary', () => {
  const collision = new CollisionSystem(5, []);
  const position = { x: 0, z: 0 };
  collision.moveCircle(0, 0, 10, 0, 0.5, position);
  assert.ok(position.x <= 4.485 + 1e-6);
  assert.ok(position.x > 4.4);
});

test('CollisionSystem finds a safe enemy spawn away from obstacles and arena edge', () => {
  const collision = new CollisionSystem(10, [{ id: 'pillar', x: 5, z: 0, radius: 1 }]);
  const position = { x: 0, z: 0 };
  assert.equal(collision.findFreePosition(5, 0, 0.5, position), true);
  assert.ok(Math.hypot(position.x - 5, position.z) >= 1.5);
  assert.ok(collision.isCircleFree(position.x, position.z, 0.5));
});

test('CollisionSystem detects swept projectile paths through obstacles', () => {
  const collision = new CollisionSystem(10, [{ x: 0, z: 0, radius: 1 }]);
  assert.equal(collision.segmentHitsAnyObstacle(-3, 0, 3, 0, 0.17), true);
  assert.equal(collision.segmentHitsAnyObstacle(-3, 3, 3, 3, 0.17), false);
});

test('MovementSystem delegates obstacle-safe movement and spawn selection', () => {
  const collision = new CollisionSystem(10, [{ x: 0, z: 0, radius: 1 }]);
  const movement = new MovementSystem(collision);
  const position = { x: 0, z: 0 };
  movement.moveCircle(-3, 0, 6, 0, 0.5, position);
  assert.ok(position.x < -1.5);
  assert.equal(movement.findSafePosition(0, 0, 0.5, position), true);
});

test('InputSystem normalizes diagonal movement and consumes dash exactly once', () => {
  const input = new InputSystem();
  const movement = { x: 0, z: 0 };
  input.keyDown('KeyW');
  input.keyDown('KeyD');
  input.readMovement(movement);
  assert.ok(Math.abs(Math.hypot(movement.x, movement.z) - 1) < 1e-9);
  assert.ok(movement.x > 0 && movement.z < 0);
  input.keyDown('ShiftLeft');
  assert.equal(input.consumeDashRequest(), true);
  assert.equal(input.consumeDashRequest(), false);
  input.clear();
  input.readMovement(movement);
  assert.equal(movement.x, 0);
  assert.equal(movement.z, 0);
});


function createMockWizardRig() {
  const part = () => ({
    position: { x: 0, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
  });
  return {
    root: part(),
    torso: part(),
    head: part(),
    leftArm: part(),
    rightArm: part(),
    staff: part(),
  };
}

test('AnimationController blends idle and locomotion poses without changing the root transform', () => {
  const rig = createMockWizardRig();
  const controller = new AnimationController(rig);
  controller.setLocomotion(true);
  controller.update(1 / 60, 1);
  assert.equal(controller.state, 'move');
  assert.ok(rig.torso.position.y > 0);
  assert.notEqual(rig.leftArm.rotation.x, 0);
  assert.equal(rig.root.rotation.x, 0);
  assert.equal(rig.root.position.y, 0);
});

test('AnimationController holds cast and dash event poses before returning to locomotion', () => {
  const rig = createMockWizardRig();
  const controller = new AnimationController(rig);
  controller.setLocomotion(true);
  assert.equal(controller.trigger('cast'), true);
  controller.setLocomotion(true);
  controller.update(0.08, 2);
  assert.equal(controller.state, 'cast');
  assert.ok(rig.staff.rotation.x < -0.1);
  controller.update(0.5, 2.5);
  assert.equal(controller.state, 'move');

  assert.equal(controller.trigger('dash'), true);
  controller.update(0.04, 3);
  assert.equal(controller.state, 'dash');
  assert.ok(rig.torso.rotation.x > 0);
  controller.update(0.3, 3.3);
  assert.equal(controller.state, 'move');
});

test('AnimationController prioritizes hurt and death, and resets cleanly for a new run', () => {
  const rig = createMockWizardRig();
  const controller = new AnimationController(rig);
  assert.equal(controller.trigger('cast'), true);
  assert.equal(controller.trigger('hurt'), true);
  assert.equal(controller.trigger('dash'), false);
  assert.equal(controller.trigger('death'), true);
  controller.update(1, 4);
  assert.equal(controller.state, 'death');
  assert.equal(controller.trigger('hurt'), false);

  controller.reset();
  controller.update(0.1, 5);
  assert.equal(controller.state, 'idle');
  assert.ok(Math.abs(rig.torso.rotation.x) < 1e-9);
  assert.ok(Number.isFinite(rig.staff.rotation.z));
});

import { DamageSystem } from '../src/game/systems/DamageSystem.js';
import { AETHER_NOVA, ETHER_BOLT } from '../src/game/spells/SpellCatalog.ts';

test('DamageSystem prevents the same attack token from damaging a target twice', () => {
  const damage = new DamageSystem();
  const target = { health: 60 };
  const attack = damage.createAttackToken();
  assert.equal(damage.apply(target, 20, attack), true);
  assert.equal(target.health, 40);
  assert.equal(damage.apply(target, 20, attack), false);
  assert.equal(target.health, 40);
  assert.equal(damage.apply(target, 50, damage.createAttackToken()), true);
  assert.equal(target.health, 0);
  assert.equal(damage.apply(target, 1, damage.createAttackToken()), false);
});

test('DamageSystem rejects invalid damage and invalid targets without mutation', () => {
  const damage = new DamageSystem();
  const target = { health: 50 };
  const token = damage.createAttackToken();
  assert.equal(damage.apply(target, 0, token), false);
  assert.equal(damage.apply(target, Number.NaN, token), false);
  assert.equal(damage.apply(target, -10, token), false);
  assert.equal(damage.apply({ health: Number.NaN }, 10, damage.createAttackToken()), false);
  assert.equal(target.health, 50);
});

test('Spell catalog defines bounded resource costs, cooldowns and hit sizes', () => {
  assert.equal(ETHER_BOLT.kind, 'projectile');
  assert.ok(ETHER_BOLT.manaCost > 0 && ETHER_BOLT.cooldownSeconds > 0);
  assert.ok(ETHER_BOLT.damage > 0 && ETHER_BOLT.speed > 0);
  assert.ok(ETHER_BOLT.radius > 0 && ETHER_BOLT.lifetimeSeconds > 0);
  assert.equal(AETHER_NOVA.kind, 'area');
  assert.ok(AETHER_NOVA.manaCost > ETHER_BOLT.manaCost);
  assert.ok(AETHER_NOVA.cooldownSeconds > ETHER_BOLT.cooldownSeconds);
  assert.ok(AETHER_NOVA.radius > 0 && AETHER_NOVA.effectDurationSeconds > 0);
});
