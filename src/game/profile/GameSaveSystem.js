export const SAVE_VERSION = 1;
export const SAVE_KEY = 'aetherfall-save';

const BASE_CODEX = Object.freeze(['mage', 'arena', 'spell-ether-bolt', 'spell-aether-nova']);
const KNOWN_CODEX_IDS = new Set([
  ...BASE_CODEX,
  'enemy-stalker',
  'enemy-brute',
  'enemy-warden',
  'shards',
]);

function defaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function finiteInteger(value, fallback = 0, maximum = Number.MAX_SAFE_INTEGER) {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(maximum, Math.floor(value)));
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizeSave(raw, legacyBestScore = 0) {
  const value = isRecord(raw) ? raw : {};
  const oldPermanent = isRecord(value.permanentUpgrades) ? value.permanentUpgrades : {};
  const oldSettings = isRecord(value.settings) ? value.settings : {};
  const oldStats = isRecord(value.stats) ? value.stats : {};
  const codexEntries = Array.isArray(value.codexEntries)
    ? [...new Set(value.codexEntries.filter((entry) => typeof entry === 'string' && KNOWN_CODEX_IDS.has(entry)))]
    : [...BASE_CODEX];

  return {
    version: SAVE_VERSION,
    bestScore: Math.max(
      finiteInteger(value.bestScore, 0),
      finiteInteger(legacyBestScore, 0),
    ),
    metaCurrency: finiteInteger(value.metaCurrency, 0),
    permanentUpgrades: {
      vitality: finiteInteger(oldPermanent.vitality, 0, 3),
      reservoir: finiteInteger(oldPermanent.reservoir, 0, 3),
      flow: finiteInteger(oldPermanent.flow, 0, 3),
    },
    codexEntries,
    settings: {
      soundEnabled: typeof oldSettings.soundEnabled === 'boolean' ? oldSettings.soundEnabled : true,
    },
    stats: {
      totalRuns: finiteInteger(oldStats.totalRuns, 0),
      highestWave: finiteInteger(oldStats.highestWave, 0),
      bossesDefeated: finiteInteger(oldStats.bossesDefeated, 0),
      enemiesDefeated: finiteInteger(oldStats.enemiesDefeated, 0),
    },
  };
}

export class GameSaveSystem {
  constructor(storage = defaultStorage()) {
    this.storage = storage;
  }

  load() {
    let legacyBestScore = 0;
    try {
      legacyBestScore = finiteInteger(Number(this.storage?.getItem('aetherfall-best') ?? 0), 0);
    } catch {
      legacyBestScore = 0;
    }

    try {
      const serialized = this.storage?.getItem(SAVE_KEY);
      if (serialized) {
        const parsed = JSON.parse(serialized);
        if (isRecord(parsed) && parsed.version === SAVE_VERSION) {
          return normalizeSave(parsed, legacyBestScore);
        }
        if (isRecord(parsed) && Number.isFinite(parsed.version) && parsed.version > SAVE_VERSION) {
          // Never overwrite a save written by a newer game build.
          return normalizeSave({}, legacyBestScore);
        }
        // Older or partially written records are normalized through the current schema.
        const migrated = normalizeSave(parsed, legacyBestScore);
        this.save(migrated);
        return migrated;
      }
    } catch {
      // Invalid JSON or unavailable storage falls back to safe defaults and legacy score.
    }

    const initial = normalizeSave({}, legacyBestScore);
    if (legacyBestScore > 0) this.save(initial);
    return initial;
  }

  save(data) {
    if (!this.storage) return false;
    try {
      const normalized = normalizeSave(data);
      this.storage.setItem(SAVE_KEY, JSON.stringify(normalized));
      return true;
    } catch {
      return false;
    }
  }
}
