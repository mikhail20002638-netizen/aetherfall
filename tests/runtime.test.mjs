import test from 'node:test';
import assert from 'node:assert/strict';
import { SimulationClock } from '../src/game/runtime/SimulationClock.js';
import { GameLoop } from '../src/game/runtime/GameLoop.js';
import { PauseManager } from '../src/game/runtime/PauseManager.js';
import { GameStateMachine } from '../src/game/runtime/GameStateMachine.js';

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
