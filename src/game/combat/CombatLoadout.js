import { DEFAULT_MAGE_CLASS, MAGE_CLASS_BY_ID } from './MageClassCatalog.js';
import { RUNE_BY_ID, RUNE_SLOT_LIMIT } from './RuneCatalog.js';

const STORAGE_KEY = 'aetherfall-combat-loadout';

function defaultStorage() {
  try {
    const desktopStorage = globalThis.aetherfallDesktop?.storage;
    if (desktopStorage && typeof desktopStorage.getItem === 'function' && typeof desktopStorage.setItem === 'function') {
      return desktopStorage;
    }
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function sanitizeRunes(value, slot) {
  if (!Array.isArray(value)) return [];
  const result = [];
  for (const id of value) {
    if (typeof id !== 'string' || !Object.hasOwn(RUNE_BY_ID, id) || result.includes(id)) continue;
    const definition = RUNE_BY_ID[id];
    if (definition.supportedSlots && !definition.supportedSlots.includes(slot)) continue;
    result.push(id);
    if (result.length >= RUNE_SLOT_LIMIT) break;
  }
  return result;
}

export class CombatLoadout {
  constructor(storage = defaultStorage(), key = STORAGE_KEY) {
    if (storage !== null && (typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function')) {
      throw new TypeError('CombatLoadout requires a storage adapter');
    }
    if (typeof key !== 'string' || key.trim().length === 0) {
      throw new TypeError('CombatLoadout requires a non-empty storage key');
    }
    this.storage = storage;
    this.key = key;
    this.classId = DEFAULT_MAGE_CLASS;
    this.runes = { bolt: [], nova: [] };
    this.read();
  }

  getClassId() {
    return this.classId;
  }

  getClass() {
    return MAGE_CLASS_BY_ID[this.classId];
  }

  selectClass(classId) {
    if (!Object.hasOwn(MAGE_CLASS_BY_ID, classId) || this.classId === classId) return false;
    this.classId = classId;
    this.persist();
    return true;
  }

  getRunes(slot) {
    if (slot !== 'bolt' && slot !== 'nova') return [];
    return [...this.runes[slot]];
  }

  toggleRune(slot, runeId) {
    if ((slot !== 'bolt' && slot !== 'nova') || !Object.hasOwn(RUNE_BY_ID, runeId)) {
      return { ok: false, reason: 'unknown' };
    }
    const current = this.runes[slot];
    const existingIndex = current.indexOf(runeId);
    if (existingIndex >= 0) {
      current.splice(existingIndex, 1);
      this.persist();
      return { ok: true, reason: 'removed' };
    }
    const selectedRune = RUNE_BY_ID[runeId];
    if (selectedRune.supportedSlots && !selectedRune.supportedSlots.includes(slot)) {
      return { ok: false, reason: 'unsupported' };
    }
    if (selectedRune.effects.elementOverride) {
      for (let index = current.length - 1; index >= 0; index -= 1) {
        if (RUNE_BY_ID[current[index]].effects.elementOverride) current.splice(index, 1);
      }
    }
    if (current.length >= RUNE_SLOT_LIMIT) return { ok: false, reason: 'full' };
    current.push(runeId);
    this.persist();
    return { ok: true, reason: 'equipped' };
  }

  getSpellModifiers(slot) {
    const result = {
      extraShots: 0,
      spreadRadians: 0.16,
      homingStrength: 0,
      lifeSteal: 0,
      pullRadius: 0,
      damageMultiplier: 1,
      radiusMultiplier: 1,
      speedMultiplier: 1,
      cooldownMultiplier: 1,
      echoDelay: 0,
      echoDamageMultiplier: 0,
      elementOverride: null,
    };
    if (slot !== 'bolt' && slot !== 'nova') return result;
    for (const runeId of this.runes[slot]) {
      const effects = RUNE_BY_ID[runeId].effects;
      result.extraShots += effects.extraShots ?? 0;
      result.homingStrength = Math.max(result.homingStrength, effects.homingStrength ?? 0);
      result.lifeSteal = Math.min(0.35, result.lifeSteal + (effects.lifeSteal ?? 0));
      result.pullRadius = Math.max(result.pullRadius, effects.pullRadius ?? 0);
      result.damageMultiplier *= effects.damageMultiplier ?? 1;
      result.radiusMultiplier *= effects.radiusMultiplier ?? 1;
      result.speedMultiplier *= effects.speedMultiplier ?? 1;
      result.cooldownMultiplier *= effects.cooldownMultiplier ?? 1;
      result.echoDelay = Math.max(result.echoDelay, effects.echoDelay ?? 0);
      result.echoDamageMultiplier = Math.max(result.echoDamageMultiplier, effects.echoDamageMultiplier ?? 0);
      if (effects.elementOverride) result.elementOverride = effects.elementOverride;
    }
    result.extraShots = Math.min(4, result.extraShots);
    result.damageMultiplier = Math.min(2.4, result.damageMultiplier);
    result.radiusMultiplier = Math.min(2, result.radiusMultiplier);
    result.speedMultiplier = Math.max(0.55, Math.min(1.5, result.speedMultiplier));
    result.cooldownMultiplier = Math.max(0.55, Math.min(1.4, result.cooldownMultiplier));
    result.echoDelay = result.echoDamageMultiplier > 0
      ? Math.max(0.3, Math.min(1.2, result.echoDelay))
      : 0;
    result.echoDamageMultiplier = Math.max(0, Math.min(0.8, result.echoDamageMultiplier));
    return result;
  }

  getSnapshot() {
    return {
      classId: this.classId,
      boltRunes: this.getRunes('bolt'),
      novaRunes: this.getRunes('nova'),
    };
  }

  read() {
    if (!this.storage) return;
    try {
      const raw = this.storage.getItem(this.key);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) return;
      if (typeof parsed.classId === 'string' && Object.hasOwn(MAGE_CLASS_BY_ID, parsed.classId)) {
        this.classId = parsed.classId;
      }
      this.runes = {
        bolt: sanitizeRunes(parsed.runes?.bolt, 'bolt'),
        nova: sanitizeRunes(parsed.runes?.nova, 'nova'),
      };
      for (const slot of ['bolt', 'nova']) {
        const elementRuneIndex = this.runes[slot].findIndex((id) => RUNE_BY_ID[id].effects.elementOverride);
        if (elementRuneIndex >= 0) {
          this.runes[slot] = this.runes[slot].filter((id, index) => !RUNE_BY_ID[id].effects.elementOverride || index === elementRuneIndex);
        }
      }
    } catch {
      this.classId = DEFAULT_MAGE_CLASS;
      this.runes = { bolt: [], nova: [] };
    }
  }

  persist() {
    if (!this.storage) return false;
    try {
      this.storage.setItem(this.key, JSON.stringify({
        version: 1,
        classId: this.classId,
        runes: this.runes,
      }));
      return true;
    } catch {
      return false;
    }
  }
}
