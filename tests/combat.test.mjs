import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MAGE_CLASSES, MAGE_CLASS_BY_ID, DEFAULT_MAGE_CLASS } from '../src/game/combat/MageClassCatalog.js';
import { RUNE_CATALOG, RUNE_SLOT_LIMIT } from '../src/game/combat/RuneCatalog.js';
import { CombatLoadout } from '../src/game/combat/CombatLoadout.js';
import { ElementalCombatSystem } from '../src/game/combat/ElementalCombatSystem.js';
import { ComboSystem } from '../src/game/combat/ComboSystem.js';
import { ChronoHistory } from '../src/game/combat/ChronoHistory.js';
import { CombatVfxSystem } from '../src/game/combat/CombatVfxSystem.js';
import { SoulSpiritSystem } from '../src/game/combat/SoulSpiritSystem.js';
import { InputSystem } from '../src/game/systems/InputSystem.js';
import { EnemyAISystem, ENEMY_AI_PHASE } from '../src/game/systems/EnemyAISystem.js';
import { ENEMY_ARCHETYPES } from '../src/game/enemies/EnemyCatalog.js';

function createMemoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
  };
}

function createGamepad({ axes = [0, 0, 0, 0], pressed = [] } = {}) {
  return {
    axes,
    buttons: Array.from({ length: 16 }, (_, index) => ({ pressed: pressed.includes(index) })),
  };
}

test('mage catalog contains five distinct, playable combat identities', () => {
  assert.equal(MAGE_CLASSES.length, 5);
  assert.equal(DEFAULT_MAGE_CLASS, 'pyromancer');
  assert.deepEqual(Object.keys(MAGE_CLASS_BY_ID).sort(), [
    'bone-reaper',
    'chronomancer',
    'frost-lord',
    'pyromancer',
    'storm-archmage',
  ]);
  assert.equal(new Set(MAGE_CLASSES.map((mage) => mage.element)).size, 5);
  assert.equal(MAGE_CLASS_BY_ID['storm-archmage'].chainTargets, 1);
  assert.ok(MAGE_CLASS_BY_ID['bone-reaper'].lifeSteal > 0);
  assert.equal(MAGE_CLASS_BY_ID.chronomancer.special, 'rewind');
});

test('CombatLoadout persists class choice and rune slots across instances', () => {
  const storage = createMemoryStorage();
  const first = new CombatLoadout(storage);
  assert.equal(first.getClassId(), 'pyromancer');
  assert.equal(first.selectClass('frost-lord'), true);
  assert.equal(first.toggleRune('bolt', 'forked-formula').reason, 'equipped');
  assert.equal(first.toggleRune('bolt', 'seeking-glyph').reason, 'equipped');
  assert.equal(first.toggleRune('nova', 'gravity-core').reason, 'equipped');
  assert.equal(first.toggleRune('bolt', 'echo-formula').reason, 'equipped');

  const reloaded = new CombatLoadout(storage);
  assert.equal(reloaded.getClassId(), 'frost-lord');
  assert.deepEqual(reloaded.getRunes('bolt'), ['forked-formula', 'seeking-glyph', 'echo-formula']);
  assert.deepEqual(reloaded.getRunes('nova'), ['gravity-core']);
});

test('CombatLoadout enforces three runes per spell and removes duplicate selections', () => {
  const loadout = new CombatLoadout(createMemoryStorage());
  assert.equal(RUNE_SLOT_LIMIT, 3);
  assert.equal(loadout.toggleRune('bolt', 'forked-formula').ok, true);
  assert.equal(loadout.toggleRune('bolt', 'seeking-glyph').ok, true);
  assert.equal(loadout.toggleRune('bolt', 'vampiric-edge').ok, true);
  assert.deepEqual(loadout.toggleRune('bolt', 'gravity-core'), { ok: false, reason: 'full' });
  assert.equal(loadout.getRunes('bolt').length, 3);
  assert.deepEqual(loadout.toggleRune('bolt', 'seeking-glyph'), { ok: true, reason: 'removed' });
  assert.equal(loadout.getRunes('bolt').length, 2);
});

test('rune transmutations are mutually exclusive and apply to the selected spell', () => {
  const loadout = new CombatLoadout(createMemoryStorage());
  assert.equal(loadout.toggleRune('bolt', 'forked-formula').ok, true);
  assert.equal(loadout.toggleRune('bolt', 'ember-transmutation').ok, true);
  assert.equal(loadout.toggleRune('bolt', 'frost-transmutation').ok, true);
  assert.deepEqual(loadout.getRunes('bolt'), ['forked-formula', 'frost-transmutation']);
  assert.equal(loadout.getSpellModifiers('bolt').elementOverride, 'frost');
  assert.equal(loadout.getSpellModifiers('nova').elementOverride, null);
  assert.equal(loadout.toggleRune('bolt', 'storm-transmutation').ok, true);
  assert.equal(loadout.getSpellModifiers('bolt').elementOverride, 'storm');
});

test('rune combinations change projectile count, seeking, damage, life-steal and cooldown', () => {
  const loadout = new CombatLoadout(createMemoryStorage());
  loadout.toggleRune('bolt', 'forked-formula');
  loadout.toggleRune('bolt', 'seeking-glyph');
  loadout.toggleRune('bolt', 'giantism');
  const modifiers = loadout.getSpellModifiers('bolt');
  assert.equal(modifiers.extraShots, 2);
  assert.equal(modifiers.homingStrength, 4.2);
  assert.equal(modifiers.damageMultiplier, 1.32);
  assert.equal(modifiers.radiusMultiplier, 1.38);
  assert.equal(modifiers.speedMultiplier, 0.86);

  loadout.toggleRune('nova', 'vampiric-edge');
  loadout.toggleRune('nova', 'quick-weave');
  const nova = loadout.getSpellModifiers('nova');
  assert.equal(nova.lifeSteal, 0.06);
  assert.equal(nova.cooldownMultiplier, 0.86);

  assert.deepEqual(loadout.toggleRune('bolt', 'giantism'), { ok: true, reason: 'removed' });
  assert.deepEqual(loadout.toggleRune('bolt', 'echo-formula'), { ok: true, reason: 'equipped' });
  const echo = loadout.getSpellModifiers('bolt');
  assert.equal(echo.echoDelay, 0.6);
  assert.equal(echo.echoDamageMultiplier, 0.62);
  assert.equal(loadout.toggleRune('nova', 'echo-formula').reason, 'unsupported');
});

test('CombatLoadout rejects unknown classes, runes and invalid slots', () => {
  const loadout = new CombatLoadout(null);
  assert.equal(loadout.selectClass('unknown-class'), false);
  assert.deepEqual(loadout.toggleRune('unknown-slot', 'giantism'), { ok: false, reason: 'unknown' });
  assert.deepEqual(loadout.toggleRune('bolt', 'unknown-rune'), { ok: false, reason: 'unknown' });
  assert.deepEqual(loadout.getRunes('unknown-slot'), []);
  assert.equal(loadout.getSpellModifiers('unknown-slot').damageMultiplier, 1);
});

test('all six cross-element reactions have explicit data and bounded stun values', () => {
  const cases = [
    ['fire', 'frost', 'thermal-shock', 23],
    ['fire', 'storm', 'plasma-arc', 20],
    ['fire', 'void', 'soul-flame', 18],
    ['frost', 'storm', 'superconductor', 19],
    ['frost', 'void', 'brittle-curse', 25],
    ['storm', 'void', 'rift-surge', 24],
  ];
  for (const [first, second, id, damage] of cases) {
    const system = new ElementalCombatSystem();
    const target = {};
    assert.equal(system.apply(target, first, 1), null);
    const reaction = system.apply(target, second, 1.1);
    assert.equal(reaction?.id, id);
    assert.equal(reaction?.damage, damage);
    assert.ok((reaction?.stunSeconds ?? 0) >= 0);
    assert.ok((reaction?.stunSeconds ?? 0) <= 1);
  }
});

test('fire burns over time, frost slows and void curse increases damage received', () => {
  const system = new ElementalCombatSystem();
  const target = {};
  system.apply(target, 'fire', 0);
  assert.equal(system.tick(target, 0.5), 4.5);
  assert.equal(system.tick(target, 0.5), 4.5);

  system.apply(target, 'frost', 1.1);
  assert.equal(system.getMovementMultiplier(target, 1.2), 0.55);
  system.apply(target, 'void', 1.3);
  assert.equal(system.getDamageTakenMultiplier(target, 1.4), 1.18);
  assert.equal(system.getMovementMultiplier(target, 3.9), 1);
});

test('ElementalCombatSystem safely ignores invalid targets, elements and time values', () => {
  const system = new ElementalCombatSystem();
  assert.equal(system.apply(null, 'fire', 0), null);
  assert.equal(system.apply({}, 'water', 0), null);
  assert.equal(system.apply({}, 'fire', Number.NaN), null);
  assert.equal(system.tick({}, -1), 0);
  assert.equal(system.getMovementMultiplier({}, 0), 1);
  assert.equal(system.getDamageTakenMultiplier({}, 0), 1);
  system.clear();
});

test('combo ranks progress through D to SSS and reward active combat', () => {
  const combo = new ComboSystem();
  assert.equal(combo.getSnapshot().rank, 'D');
  combo.registerHit();
  combo.registerDodge();
  assert.ok(combo.getSnapshot().score > 100);
  assert.ok(['C', 'B'].includes(combo.getSnapshot().rank));
  for (let index = 0; index < 24; index += 1) combo.registerHit();
  assert.equal(combo.getSnapshot().rank, 'SSS');
  assert.equal(combo.getSnapshot().multiplier, 1.6);
  combo.registerReaction();
  assert.equal(combo.getSnapshot().lastAction, 'reaction');
});

test('combo timer prevents decay while active and eventually drops the rank', () => {
  const combo = new ComboSystem();
  for (let index = 0; index < 12; index += 1) combo.registerHit();
  const starting = combo.getSnapshot().score;
  combo.update(2);
  assert.equal(combo.getSnapshot().score, starting);
  combo.update(2.8);
  assert.equal(combo.getSnapshot().score, starting);
  combo.update(1);
  assert.ok(combo.getSnapshot().score < starting);
  combo.update(20);
  assert.equal(combo.getSnapshot().rank, 'D');
  assert.equal(combo.getSnapshot().score, 0);
  assert.equal(combo.getSnapshot().lastAction, 'none');
});

test('ChronoHistory returns a safe position and health from three seconds earlier', () => {
  const history = new ChronoHistory(181, 1 / 30);
  for (let frame = 0; frame <= 180; frame += 1) {
    const time = frame / 30;
    history.record(time, time * 2, -time, 80 + time);
  }
  const out = { time: 0, x: 0, z: 0, health: 0 };
  assert.equal(history.getAvailableSeconds(6), 3);
  assert.equal(history.getAvailableSeconds(Number.NaN), 0);
  assert.equal(history.read(3, 6, out), true);
  assert.ok(out.time <= 3);
  assert.ok(out.time >= 2.95);
  assert.equal(out.x, out.time * 2);
  assert.equal(out.z, -out.time);
  assert.equal(out.health, 80 + out.time);
});

test('ChronoHistory rejects short history, non-monotonic samples and corrupt output requests', () => {
  const history = new ChronoHistory(8, 0.1);
  const out = { time: 0, x: 0, z: 0, health: 0 };
  history.record(0, 0, 0, 100);
  history.record(0.1, 1, 0, 100);
  assert.equal(history.read(3, 3.2, out), false);
  assert.equal(history.getAvailableSeconds(3.2), 0);
  assert.equal(history.record(0.05, 0, 0, 100), false);
  assert.equal(history.record(0.2, Number.NaN, 0, 100), false);
  assert.equal(history.read(0, 1, out), false);
  assert.equal(history.read(1, 1, null), false);
});

test('gamepad deadzones analog drift, normalizes movement and emits one action per button edge', () => {
  const input = new InputSystem();
  const out = { x: 0, z: 0, aimX: 0, aimZ: 0 };
  const drifting = createGamepad({ axes: [0.1, -0.1, 0, 0] });
  assert.equal(input.readGamepad(drifting, out), true);
  assert.equal(out.x, 0);
  assert.equal(out.z, 0);

  const active = createGamepad({ axes: [1, -1, 0.5, 0], pressed: [0, 2] });
  input.readGamepad(active, out);
  const movement = { x: 0, z: 0 };
  input.readMovement(movement, out);
  assert.ok(Math.abs(Math.hypot(movement.x, movement.z) - 1) < 1e-9);
  assert.ok(out.aimX > 0);
  assert.equal(input.consumeCastRequest(), true);
  assert.equal(input.consumeDashRequest(), true);
  input.readGamepad(active, out);
  assert.equal(input.consumeCastRequest(), false);
  assert.equal(input.consumeDashRequest(), false);

  input.readGamepad(createGamepad(), out);
  input.readGamepad(active, out);
  assert.equal(input.consumeCastRequest(), true);
  assert.equal(input.consumeDashRequest(), true);
});

test('gamepad special buttons map to nova and time rewind, then clear cleanly', () => {
  const input = new InputSystem();
  const out = { x: 0, z: 0, aimX: 0, aimZ: 0 };
  input.readGamepad(createGamepad({ pressed: [1, 3] }), out);
  assert.equal(input.consumeNovaRequest(), true);
  assert.equal(input.consumeRewindRequest(), true);
  input.clear();
  assert.equal(input.consumeNovaRequest(), false);
  assert.equal(input.consumeRewindRequest(), false);
});

test('EnemyAISystem stuns an attack windup and resumes approach after the stun expires', () => {
  const ai = new EnemyAISystem();
  const state = ai.createState(ENEMY_ARCHETYPES.stalker, 0);
  assert.equal(ai.stun(state, 0.4), true);
  assert.equal(state.phase, ENEMY_AI_PHASE.STUNNED);
  assert.equal(ai.update(state, 0.15, 0), null);
  assert.equal(state.phase, ENEMY_AI_PHASE.STUNNED);
  assert.equal(ai.update(state, 0.3, 0), ENEMY_AI_PHASE.APPROACH);
  assert.equal(state.phase, ENEMY_AI_PHASE.APPROACH);
});

test('EnemyAISystem will not stun a defeated enemy or accept invalid durations', () => {
  const ai = new EnemyAISystem();
  const state = ai.createState(ENEMY_ARCHETYPES.stalker, 0);
  assert.equal(ai.stun(state, 0), false);
  assert.equal(ai.stun(state, Number.NaN), false);
  ai.defeat(state);
  assert.equal(ai.stun(state, 1), false);
  assert.equal(state.phase, ENEMY_AI_PHASE.DEFEATED);
});

test('CombatVfxSystem uses pooled shader impacts and lightning without leaking scene children', () => {
  const scene = new THREE.Scene();
  const vfx = new CombatVfxSystem(scene, 2, 1, 1);
  const origin = new THREE.Vector3(1, 0, 2);
  const target = new THREE.Vector3(3, 0, 4);
  assert.equal(vfx.spawnImpact(origin, 'fire'), true);
  assert.equal(vfx.spawnImpact(origin, 'frost'), true);
  assert.equal(vfx.spawnImpact(origin, 'storm'), false);
  assert.equal(vfx.spawnTrail(origin, 'fire'), true);
  assert.equal(vfx.spawnTrail(origin, 'frost'), false);
  assert.equal(vfx.spawnLightning(origin, target), true);
  assert.equal(scene.children.length, 4);
  vfx.update(0.08, 1.5);
  vfx.clear();
  assert.equal(scene.children.length, 4);
  vfx.dispose();
  assert.equal(scene.children.length, 0);
});

test('rune catalog remains bounded and every definition carries a complete description', () => {
  assert.ok(RUNE_CATALOG.length >= 10);
  for (const rune of RUNE_CATALOG) {
    assert.ok(rune.id.length > 0);
    assert.ok(rune.name.length > 0);
    assert.ok(rune.description.length > 0);
  }
});

test('Bone Reaper spirits orbit their owner, attack targets and clean up their scene objects', () => {
  const scene = new THREE.Scene();
  const spirits = new SoulSpiritSystem(scene, 2);
  const target = { group: new THREE.Group() };
  target.group.position.set(1.5, 0, 1.5);
  const owner = new THREE.Vector3(0, 0, 0);
  let attacks = 0;
  const onAttack = () => {
    attacks += 1;
    return true;
  };

  spirits.update(0.75, 0.75, owner, [target], true, onAttack);
  assert.equal(attacks, 1);
  spirits.update(2, 2.75, owner, [target], true, onAttack);
  assert.equal(attacks, 2);
  assert.equal(scene.children.length, 2);
  spirits.clear();
  assert.ok(scene.children.every((group) => !group.visible));
  spirits.dispose();
  assert.equal(scene.children.length, 0);
});

test('SoulSpiritSystem stops its attack pass when the game changes phase', () => {
  const scene = new THREE.Scene();
  const spirits = new SoulSpiritSystem(scene, 2);
  const target = { group: new THREE.Group() };
  target.group.position.set(1, 0, 0);
  let attacks = 0;
  spirits.update(3, 3, new THREE.Vector3(), [target], true, () => {
    attacks += 1;
    return false;
  });
  assert.equal(attacks, 1);
  spirits.dispose();
});
