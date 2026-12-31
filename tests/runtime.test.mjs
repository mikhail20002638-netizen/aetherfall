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
import { DamageSystem } from '../src/game/systems/DamageSystem.js';
import { AETHER_NOVA, ETHER_BOLT } from '../src/game/spells/SpellCatalog.js';
import { RunProgressionSystem } from '../src/game/progression/RunProgressionSystem.js';
import { UPGRADE_CATALOG } from '../src/game/progression/UpgradeCatalog.js';
import { MetaProgressionStore } from '../src/game/progression/MetaProgressionStore.js';
import { AudioManager } from '../src/game/audio/AudioManager.js';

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

test('GameStateMachine permits only supported run transitions and returns after a finished run', () => {
  const state = new GameStateMachine();
  assert.equal(state.transition('playing'), 'playing');
  assert.equal(state.transition('paused'), 'paused');
  assert.equal(state.transition('playing'), 'playing');
  assert.equal(state.transition('game-over'), 'game-over');
  assert.equal(state.transition('playing'), 'playing');
  assert.equal(state.transition('game-over'), 'game-over');
  assert.throws(() => state.transition('paused'), /Invalid game phase transition/);
  assert.equal(state.transition('menu'), 'menu');
  assert.equal(state.transition('playing'), 'playing');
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

import { EnemyAISystem, ENEMY_AI_PHASE } from '../src/game/systems/EnemyAISystem.js';
import { ENEMY_ARCHETYPES } from '../src/game/enemies/EnemyCatalog.js';

test('EnemyAISystem transitions through approach, windup, strike and recovery exactly once', () => {
  const ai = new EnemyAISystem();
  const state = ai.createState(ENEMY_ARCHETYPES.stalker, 0);
  assert.equal(ai.update(state, 0.1, 2), ENEMY_AI_PHASE.WINDUP);
  assert.equal(state.phase, 'windup');
  assert.equal(ai.update(state, 0.5, 2), null);
  assert.equal(ai.update(state, 0.5, 2), ENEMY_AI_PHASE.STRIKE);
  assert.equal(state.phase, 'strike');
  assert.equal(ai.update(state, 0.2, 2), ENEMY_AI_PHASE.RECOVER);
  assert.equal(state.phase, 'recover');
  assert.equal(ai.update(state, 0.8, 2), null);
  assert.equal(ai.update(state, 0.1, 2), ENEMY_AI_PHASE.APPROACH);
  assert.equal(state.phase, 'approach');
});

test('EnemyAISystem does not begin an attack before range and cooldown are satisfied', () => {
  const ai = new EnemyAISystem();
  const state = ai.createState(ENEMY_ARCHETYPES.brute, 0.5);
  assert.equal(ai.update(state, 0.2, 1), null);
  assert.equal(state.phase, 'approach');
  assert.equal(ai.update(state, 0.3, 5), null);
  assert.equal(ai.update(state, 0.01, 4), ENEMY_AI_PHASE.WINDUP);
});

test('EnemyAI attack center can be fixed at windup and remains unchanged until strike', () => {
  const ai = new EnemyAISystem();
  const state = ai.createState(ENEMY_ARCHETYPES.warden, 0);
  assert.equal(ai.update(state, 0, 3), ENEMY_AI_PHASE.WINDUP);
  state.attackTargetX = 12.5;
  state.attackTargetZ = -4.25;
  state.hasAttackTarget = true;
  assert.equal(ai.update(state, 1, 3), null);
  assert.equal(state.attackTargetX, 12.5);
  assert.equal(state.attackTargetZ, -4.25);
  assert.equal(ai.update(state, 1, 3), ENEMY_AI_PHASE.STRIKE);
  assert.equal(state.strikeResolved, true);
});

test('EnemyAISystem reset clears stale attack targets and defeat locks the state', () => {
  const ai = new EnemyAISystem();
  const state = ai.createState(ENEMY_ARCHETYPES.stalker, 0);
  ai.update(state, 0, 2);
  state.attackTargetX = 3;
  state.attackTargetZ = 4;
  state.hasAttackTarget = true;
  ai.reset(state, 0.25);
  assert.equal(state.phase, 'approach');
  assert.equal(state.hasAttackTarget, false);
  assert.equal(state.attackTargetX, 0);
  assert.equal(state.attackTargetZ, 0);
  ai.defeat(state);
  assert.equal(state.phase, 'defeated');
  assert.equal(ai.update(state, 1, 0), null);
});

test('Warden alternates large and focused attacks with matching warning radius and damage', () => {
  const ai = new EnemyAISystem();
  const state = ai.createState(ENEMY_ARCHETYPES.warden, 0);
  assert.equal(ai.update(state, 0, 3), ENEMY_AI_PHASE.WINDUP);
  assert.equal(state.attackRadius, ENEMY_ARCHETYPES.warden.attackRadius);
  assert.equal(state.attackDamage, ENEMY_ARCHETYPES.warden.damage);
  ai.update(state, ENEMY_ARCHETYPES.warden.telegraphSeconds, 3);
  assert.equal(state.phase, 'strike');
  ai.update(state, ENEMY_ARCHETYPES.warden.strikeSeconds, 3);
  ai.update(state, ENEMY_ARCHETYPES.warden.recoverySeconds, 3);
  assert.equal(state.phase, 'approach');
  assert.equal(ai.update(state, ENEMY_ARCHETYPES.warden.attackCooldown, 3), ENEMY_AI_PHASE.WINDUP);
  assert.equal(state.attackRadius, ENEMY_ARCHETYPES.warden.secondaryAttackRadius);
  assert.equal(state.attackDamage, ENEMY_ARCHETYPES.warden.secondaryDamage);
  assert.equal(state.timer, ENEMY_ARCHETYPES.warden.secondaryTelegraphSeconds);
});


test('RunProgressionSystem grants levels and offers three distinct upgrade choices', () => {
  const progression = new RunProgressionSystem(UPGRADE_CATALOG, () => 0.25);
  assert.equal(progression.gainExperience(99), 0);
  assert.equal(progression.level, 1);
  assert.equal(progression.gainExperience(1), 1);
  assert.equal(progression.level, 2);
  assert.equal(progression.experience, 0);
  assert.equal(progression.experienceToNext, 135);
  const choices = progression.getChoices();
  assert.equal(choices.length, 3);
  assert.equal(new Set(choices.map((choice) => choice.id)).size, 3);
});

test('RunProgressionSystem rejects invalid choices and advances queued level-ups one at a time', () => {
  const progression = new RunProgressionSystem(UPGRADE_CATALOG, () => 0.4);
  assert.equal(progression.gainExperience(500), 3);
  assert.equal(progression.pendingLevelUps, 3);
  const firstChoice = progression.getChoices()[0];
  assert.ok(firstChoice);
  assert.equal(progression.choose('not-a-real-upgrade'), null);
  const chosen = progression.choose(firstChoice.id);
  assert.equal(chosen?.id, firstChoice.id);
  assert.equal(progression.pendingLevelUps, 2);
  assert.equal(progression.getChoices().length, 3);
  assert.equal(progression.choose('not-in-current-offer'), null);

  while (progression.pendingLevelUps > 0) {
    const nextChoice = progression.getChoices()[0];
    assert.ok(nextChoice);
    assert.ok(progression.choose(nextChoice.id));
  }
  assert.equal(progression.pendingLevelUps, 0);
  assert.deepEqual(progression.getChoices(), []);
});

test('RunProgressionSystem enforces stack limits and filters maxed upgrades from later rolls', () => {
  const progression = new RunProgressionSystem(UPGRADE_CATALOG, () => 0);
  for (let count = 0; count < 3; count += 1) {
    progression.gainExperience(count === 0 ? 100 : 135 + (count - 1) * 35);
    const vitality = progression.getChoices().find((choice) => choice.id === 'vitality');
    assert.ok(vitality);
    assert.ok(progression.choose('vitality'));
  }
  assert.equal(progression.getStackCount('vitality'), 3);
  progression.gainExperience(1000);
  assert.equal(progression.getChoices().some((choice) => choice.id === 'vitality'), false);
});

test('RunProgressionSystem resets temporary upgrades, level, experience and XP multiplier for a new run', () => {
  const progression = new RunProgressionSystem(UPGRADE_CATALOG, () => 0.999999);
  progression.gainExperience(100);
  assert.ok(progression.choose('arcane-bounty'));
  assert.ok(progression.experienceGainMultiplier > 1);
  progression.gainExperience(200);
  progression.reset();
  assert.equal(progression.level, 1);
  assert.equal(progression.experience, 0);
  assert.equal(progression.pendingLevelUps, 0);
  assert.equal(progression.experienceGainMultiplier, 1);
  assert.deepEqual(progression.getChoices(), []);
});

test('GameStateMachine pauses the run during upgrade selection and resumes afterward', () => {
  const state = new GameStateMachine();
  state.transition('playing');
  assert.equal(state.transition('upgrade'), 'upgrade');
  assert.throws(() => state.transition('paused'), /Invalid game phase transition/);
  assert.equal(state.transition('playing'), 'playing');
  assert.equal(state.transition('game-over'), 'game-over');
});


function createMemoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
  };
}

test('MetaProgressionStore migrates the legacy best score and exposes starter codex entries', () => {
  const meta = new MetaProgressionStore(createMemoryStorage({ 'aetherfall-best': '1350' }));
  const snapshot = meta.getSnapshot();
  assert.equal(snapshot.bestScore, 1350);
  assert.equal(snapshot.sigils, 0);
  assert.equal(snapshot.codex.find((entry) => entry.id === 'ether-bolt')?.discovered, true);
  assert.equal(snapshot.codex.find((entry) => entry.id === 'warden')?.discovered, false);
});

test('MetaProgressionStore migrates version zero and clamps untrusted save values', () => {
  const legacy = {
    version: 0,
    shards: 17,
    bestScore: 240,
    upgrades: { vitality: 99, reservoir: -2, spellcraft: 1.8 },
    codexUnlocked: ['stalker', 'unknown-entry'],
    settings: { soundEnabled: false },
  };
  const meta = new MetaProgressionStore(createMemoryStorage({ 'aetherfall-meta': JSON.stringify(legacy) }));
  const snapshot = meta.getSnapshot();
  assert.equal(snapshot.sigils, 17);
  assert.equal(snapshot.bestScore, 240);
  assert.equal(snapshot.upgrades.find((upgrade) => upgrade.id === 'vitality')?.rank, 3);
  assert.equal(snapshot.upgrades.find((upgrade) => upgrade.id === 'reservoir')?.rank, 0);
  assert.equal(snapshot.upgrades.find((upgrade) => upgrade.id === 'spellcraft')?.rank, 1);
  assert.equal(snapshot.settings.soundEnabled, false);
  assert.equal(snapshot.achievements.find((entry) => entry.id === 'first-step')?.unlocked, false);
  assert.equal(snapshot.achievements.find((entry) => entry.id === 'hunter')?.progress, 0);
  assert.equal(snapshot.achievements.find((entry) => entry.id === 'hunter')?.target, 25);
  assert.equal(snapshot.settings.quality, 'medium');
  assert.equal(snapshot.settings.volume, 0.72);
  assert.equal(snapshot.codex.find((entry) => entry.id === 'stalker')?.discovered, true);
  assert.equal(snapshot.codex.some((entry) => entry.id === 'unknown-entry'), false);
});

test('MetaProgressionStore unlocks persistent achievements and pays each reward once', () => {
  const storage = createMemoryStorage();
  const meta = new MetaProgressionStore(storage);

  const firstReward = meta.recordRun({ score: 120, kills: 2, wave: 1 });
  assert.equal(firstReward, 9);
  let snapshot = meta.getSnapshot();
  assert.equal(snapshot.achievements.find((entry) => entry.id === 'first-step')?.unlocked, true);
  assert.equal(snapshot.achievements.find((entry) => entry.id === 'hunter')?.unlocked, false);
  assert.equal(snapshot.achievements.find((entry) => entry.id === 'hunter')?.progress, 2);
  assert.equal(snapshot.achievements.find((entry) => entry.id === 'hunter')?.target, 25);

  const milestoneReward = meta.recordRun({ score: 400, kills: 24, bossKills: 1, wave: 10 });
  assert.equal(milestoneReward, 71);
  snapshot = meta.getSnapshot();
  assert.equal(snapshot.totalKills, 26);
  assert.equal(snapshot.totalBossKills, 1);
  assert.equal(snapshot.bestWave, 10);
  assert.equal(snapshot.achievements.find((entry) => entry.id === 'hunter')?.unlocked, true);
  assert.equal(snapshot.achievements.find((entry) => entry.id === 'hunter')?.progress, 25);
  assert.equal(snapshot.achievements.find((entry) => entry.id === 'warden-slayer')?.unlocked, true);
  assert.equal(snapshot.achievements.find((entry) => entry.id === 'rift-explorer')?.unlocked, true);
  assert.equal(snapshot.achievements.find((entry) => entry.id === 'veteran')?.unlocked, false);

  const repeatReward = meta.recordRun({ score: 50, kills: 0, bossKills: 0, wave: 1 });
  assert.equal(repeatReward, 0);
  assert.equal(meta.getSnapshot().sigils, 80);

  meta.recordRun();
  const veteranReward = meta.recordRun();
  assert.equal(veteranReward, 15);
  assert.equal(meta.getSnapshot().achievements.find((entry) => entry.id === 'veteran')?.unlocked, true);
  assert.equal(meta.getSnapshot().sigils, 95);
});

test('MetaProgressionStore migrates saved version one without losing progress or settings', () => {
  const previousSave = {
    version: 1,
    sigils: 31,
    bestScore: 720,
    completedRuns: 3,
    totalKills: 16,
    upgrades: { vitality: 1, reservoir: 0, spellcraft: 2 },
    codexUnlocked: ['warden'],
    settings: { soundEnabled: false, quality: 'high', volume: 0.35 },
  };
  const meta = new MetaProgressionStore(createMemoryStorage({ 'aetherfall-meta': JSON.stringify(previousSave) }));
  const snapshot = meta.getSnapshot();
  assert.equal(snapshot.sigils, 31);
  assert.equal(snapshot.completedRuns, 3);
  assert.equal(snapshot.totalKills, 16);
  assert.equal(snapshot.totalBossKills, 0);
  assert.equal(snapshot.bestWave, 0);
  assert.equal(snapshot.settings.soundEnabled, false);
  assert.equal(snapshot.settings.quality, 'high');
  assert.equal(snapshot.settings.volume, 0.35);
  assert.equal(snapshot.achievements.find((entry) => entry.id === 'first-step')?.unlocked, false);
});

test('MetaProgressionStore awards persistent currency and tracks lifetime run statistics', () => {
  const meta = new MetaProgressionStore(createMemoryStorage());
  const reward = meta.recordRun({ score: 850, kills: 6, wave: 5 });
  assert.equal(reward, 13);
  const snapshot = meta.getSnapshot();
  assert.equal(snapshot.sigils, 13);
  assert.equal(snapshot.bestScore, 850);
  assert.equal(snapshot.completedRuns, 1);
  assert.equal(snapshot.totalKills, 6);
  meta.recordRun({ score: 300, kills: 2, wave: 1 });
  assert.equal(meta.getSnapshot().bestScore, 850);
  assert.equal(meta.getSnapshot().sigils, 14);
});

test('MetaProgressionStore purchases upgrades atomically and enforces currency and rank limits', () => {
  const meta = new MetaProgressionStore(createMemoryStorage());
  assert.equal(meta.purchaseUpgrade('vitality').reason, 'insufficient');
  meta.recordRun({ kills: 20, wave: 1 });
  assert.equal(meta.getSnapshot().sigils, 18);
  assert.deepEqual(meta.purchaseUpgrade('vitality'), { ok: true, reason: 'purchased' });
  assert.equal(meta.getSnapshot().sigils, 10);
  assert.deepEqual(meta.getStartingBonuses(), { maxHealth: 10, maxMana: 0, boltDamage: 0 });
  assert.equal(meta.purchaseUpgrade('not-real').reason, 'unknown');
  assert.equal(meta.purchaseUpgrade('vitality').reason, 'insufficient');

  meta.recordRun({ kills: 40, wave: 1 });
  assert.equal(meta.purchaseUpgrade('vitality').ok, true);
  meta.recordRun({ kills: 60, wave: 1 });
  assert.equal(meta.purchaseUpgrade('vitality').ok, true);
  assert.equal(meta.purchaseUpgrade('vitality').reason, 'maxed');
});

test('MetaProgressionStore persists settings, purchases, and codex unlocks across instances', () => {
  const storage = createMemoryStorage();
  const first = new MetaProgressionStore(storage);
  first.recordRun({ kills: 20, wave: 1 });
  first.purchaseUpgrade('vitality');
  first.unlockCodexEntry('warden');
  first.setSoundEnabled(false);
  first.setQuality('high');
  first.setVolume(0.42);

  const reloaded = new MetaProgressionStore(storage);
  const snapshot = reloaded.getSnapshot();
  assert.equal(snapshot.sigils, 10);
  assert.equal(snapshot.upgrades.find((upgrade) => upgrade.id === 'vitality')?.rank, 1);
  assert.equal(snapshot.codex.find((entry) => entry.id === 'warden')?.discovered, true);
  assert.equal(snapshot.settings.soundEnabled, false);
  assert.equal(snapshot.settings.quality, 'high');
  assert.equal(snapshot.settings.volume, 0.42);
});

test('MetaProgressionStore survives corrupt JSON and unavailable storage without throwing', () => {
  const corrupt = new MetaProgressionStore(createMemoryStorage({ 'aetherfall-meta': '{broken json' }));
  assert.equal(corrupt.getSnapshot().sigils, 0);
  assert.equal(corrupt.getSnapshot().settings.soundEnabled, true);

  const unavailable = new MetaProgressionStore(null);
  unavailable.recordRun({ score: 10, kills: 2, wave: 1 });
  assert.equal(unavailable.getSnapshot().sigils, 9);
  assert.equal(unavailable.setBestScore(25), true);
});


function createMockAudioContext() {
  const oscillators = [];
  const gains = [];
  const context = {
    state: 'suspended',
    currentTime: 1,
    destination: {},
    oscillators,
    gains,
    async resume() { this.state = 'running'; },
    async suspend() { this.state = 'suspended'; },
    async close() { this.state = 'closed'; },
    createOscillator() {
      const oscillator = {
        type: 'sine',
        frequency: {
          value: 0,
          setValueAtTime(value) { this.value = value; },
          exponentialRampToValueAtTime(value) { this.value = value; },
        },
        onended: null,
        started: false,
        stopped: false,
        disconnected: false,
        connect() {},
        disconnect() { this.disconnected = true; },
        start() { this.started = true; },
        stop() {
          this.stopped = true;
          this.onended?.();
        },
      };
      oscillators.push(oscillator);
      return oscillator;
    },
    createGain() {
      const gain = {
        gain: {
          value: 0,
          setValueAtTime(value) { this.value = value; },
          exponentialRampToValueAtTime(value) { this.value = value; },
        },
        disconnected: false,
        connect() {},
        disconnect() { this.disconnected = true; },
      };
      gains.push(gain);
      return gain;
    },
  };
  return context;
}

test('AudioManager lazily creates sound, respects mute state, and disposes active nodes', async () => {
  const context = createMockAudioContext();
  let factoryCalls = 0;
  const audio = new AudioManager(() => {
    factoryCalls += 1;
    return context;
  });

  assert.equal(audio.playTone(440, 0.12), true);
  assert.equal(factoryCalls, 1);
  assert.equal(context.oscillators.length, 1);
  assert.equal(context.oscillators[0]?.started, true);
  assert.equal(context.gains[1]?.gain.value, 0.72);
  audio.setVolume(0.31);
  assert.equal(context.gains[1]?.gain.value, 0.31);

  audio.setEnabled(false);
  assert.equal(context.state, 'suspended');
  assert.equal(audio.playTone(520, 0.1), false);
  assert.equal(context.oscillators.length, 1);

  audio.setEnabled(true);
  assert.equal(context.state, 'running');
  assert.equal(audio.playTone(680, 0.1, 'triangle'), true);
  assert.equal(context.oscillators.length, 2);

  audio.dispose();
  assert.equal(context.state, 'closed');
  assert.equal(audio.activeNodes.size, 0);
  assert.ok(context.oscillators.every((oscillator) => oscillator.stopped && oscillator.disconnected));
  assert.ok(context.gains.every((gain) => gain.disconnected));
  assert.equal(audio.playTone(300, 0.1), false);
  assert.equal(audio.volume, 0.31);
});

test('AudioManager rejects invalid frequencies and durations without creating a context', () => {
  let factoryCalls = 0;
  const audio = new AudioManager(() => {
    factoryCalls += 1;
    return createMockAudioContext();
  });
  assert.equal(audio.playTone(0, 0.1), false);
  assert.equal(audio.playTone(300, 0), false);
  assert.equal(audio.playTone(Number.NaN, 0.2), false);
  assert.equal(factoryCalls, 0);
  audio.dispose();
});


test('MetaProgressionStore clamps volume preferences and ignores non-finite updates', () => {
  const meta = new MetaProgressionStore(createMemoryStorage());
  assert.equal(meta.setVolume(1.8), true);
  assert.equal(meta.getSnapshot().settings.volume, 1);
  assert.equal(meta.setVolume(-0.4), true);
  assert.equal(meta.getSnapshot().settings.volume, 0);
  assert.equal(meta.setVolume(Number.NaN), false);
  assert.equal(meta.getSnapshot().settings.volume, 0);
});
