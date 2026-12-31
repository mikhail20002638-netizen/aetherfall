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
import { GameSaveSystem, SAVE_KEY } from '../src/game/profile/GameSaveSystem.js';
import { MetaProgressionSystem } from '../src/game/profile/MetaProgressionSystem.js';
import { META_UPGRADE_CATALOG } from '../src/game/profile/MetaUpgradeCatalog.js';

class MemoryStorage {
  constructor() { this.values = new Map(); }
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, String(value)); }
}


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

test('GameSaveSystem migrates the legacy best score and creates a versioned profile', () => {
  const storage = new MemoryStorage();
  storage.setItem('aetherfall-best', '1234');
  const save = new GameSaveSystem(storage);
  const profile = save.load();
  assert.equal(profile.version, 1);
  assert.equal(profile.bestScore, 1234);
  assert.deepEqual(profile.permanentUpgrades, { vitality: 0, reservoir: 0, flow: 0 });
  assert.ok(profile.codexEntries.includes('mage'));
  assert.ok(storage.getItem(SAVE_KEY));
});

test('GameSaveSystem safely recovers corrupt JSON and clamps untrusted fields', () => {
  const storage = new MemoryStorage();
  storage.setItem('aetherfall-best', '450');
  storage.setItem(SAVE_KEY, '{bad-json');
  const fallback = new GameSaveSystem(storage).load();
  assert.equal(fallback.bestScore, 450);
  assert.equal(fallback.metaCurrency, 0);

  storage.setItem(SAVE_KEY, JSON.stringify({
    version: 1,
    bestScore: -10,
    metaCurrency: -99,
    permanentUpgrades: { vitality: 99, reservoir: -5, flow: 2.8 },
    settings: { soundEnabled: 'yes' },
    stats: { totalRuns: -1, highestWave: 12.9 },
    codexEntries: ['mage', 'mage', 42],
  }));
  const normalized = new GameSaveSystem(storage).load();
  assert.equal(normalized.bestScore, 0);
  assert.equal(normalized.metaCurrency, 0);
  assert.deepEqual(normalized.permanentUpgrades, { vitality: 3, reservoir: 0, flow: 2 });
  assert.equal(normalized.settings.soundEnabled, true);
  assert.equal(normalized.stats.totalRuns, 0);
  assert.equal(normalized.stats.highestWave, 12);
  assert.deepEqual(normalized.codexEntries, ['mage']);
});

test('MetaProgressionSystem banks shards and persists run statistics', () => {
  const storage = new MemoryStorage();
  const system = new MetaProgressionSystem(new GameSaveSystem(storage));
  assert.equal(system.recordRunEnd({ score: 115, wave: 5, bossesDefeated: 1, enemiesDefeated: 8 }), 23);
  const reloaded = new MetaProgressionSystem(new GameSaveSystem(storage));
  const snapshot = reloaded.getSnapshot();
  assert.equal(snapshot.metaCurrency, 23);
  assert.equal(snapshot.stats.totalRuns, 1);
  assert.equal(snapshot.stats.highestWave, 5);
  assert.equal(snapshot.stats.bossesDefeated, 1);
  assert.equal(snapshot.stats.enemiesDefeated, 8);
});

test('MetaProgressionSystem enforces funds and maximum levels for permanent upgrades', () => {
  const storage = new MemoryStorage();
  const system = new MetaProgressionSystem(new GameSaveSystem(storage));
  system.recordRunEnd({ score: 100, wave: 2 });
  const first = system.purchaseUpgrade('vitality');
  assert.equal(first?.success, true);
  assert.equal(first?.cost, 20);
  assert.equal(first?.level, 1);
  assert.deepEqual(system.getPermanentBonuses(), { maxHealth: 10, maxMana: 0, manaRegeneration: 0 });
  assert.equal(system.purchaseUpgrade('reservoir')?.reason, 'insufficient-funds');

  system.recordRunEnd({ score: 500, wave: 4 });
  assert.equal(system.purchaseUpgrade('vitality')?.level, 2);
  system.recordRunEnd({ score: 500, wave: 4 });
  assert.equal(system.purchaseUpgrade('vitality')?.level, 3);
  system.recordRunEnd({ score: 500, wave: 4 });
  assert.equal(system.purchaseUpgrade('vitality')?.reason, 'max-level');
  assert.equal(META_UPGRADE_CATALOG.find((item) => item.id === 'vitality')?.maxLevel, 3);
});

test('MetaProgressionSystem unlocks known Codex entries once and persists sound settings', () => {
  const storage = new MemoryStorage();
  const system = new MetaProgressionSystem(new GameSaveSystem(storage));
  assert.equal(system.unlockCodexEntry('enemy-warden'), true);
  assert.equal(system.unlockCodexEntry('enemy-warden'), false);
  assert.equal(system.unlockCodexEntry('not-a-codex-entry'), false);
  assert.equal(system.setSoundEnabled(false), true);
  const reloaded = new MetaProgressionSystem(new GameSaveSystem(storage));
  assert.ok(reloaded.getSnapshot().codexEntries.includes('enemy-warden'));
  assert.equal(reloaded.getSoundEnabled(), false);
});

test('GameSaveSystem does not overwrite a future-version profile and tolerates unavailable storage', () => {
  const storage = new MemoryStorage();
  const futureProfile = JSON.stringify({ version: 99, metaCurrency: 987, bestScore: 654 });
  storage.setItem(SAVE_KEY, futureProfile);
  const fallback = new GameSaveSystem(storage).load();
  assert.equal(fallback.metaCurrency, 0);
  assert.equal(storage.getItem(SAVE_KEY), futureProfile);

  const unavailable = new GameSaveSystem(null);
  const safeDefaults = unavailable.load();
  assert.equal(safeDefaults.version, 1);
  assert.equal(safeDefaults.bestScore, 0);
  assert.equal(unavailable.save(safeDefaults), false);
});
