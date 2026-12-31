const STORAGE_KEY = 'aetherfall-meta';
const STORAGE_VERSION = 2;

const META_UPGRADES = Object.freeze([
  Object.freeze({ id: 'vitality', title: 'Жизненный источник', description: 'Постоянно увеличивает начальный запас здоровья на 10.', costs: Object.freeze([8, 14, 22]) }),
  Object.freeze({ id: 'reservoir', title: 'Глубокий резервуар', description: 'Постоянно увеличивает начальный запас маны на 15.', costs: Object.freeze([8, 14, 22]) }),
  Object.freeze({ id: 'spellcraft', title: 'Точная формула', description: 'Увеличивает урон обычного заклинания на 3 с начала каждого забега.', costs: Object.freeze([10, 18, 28]) }),
]);

const CODEX_ENTRIES = Object.freeze([
  Object.freeze({ id: 'ether-bolt', category: 'spell', title: 'Эфирный снаряд', description: 'Стабильная формула дальнего боя. Быстро расходует малую часть запаса эфира.' }),
  Object.freeze({ id: 'aether-nova', category: 'spell', title: 'Эфирный импульс', description: 'Круговой выброс энергии вокруг хранителя. Полезен, когда сущности подходят слишком близко.' }),
  Object.freeze({ id: 'stalker', category: 'enemy', title: 'Осколочный охотник', description: 'Подвижная сущность, которая стремится сократить дистанцию и вынуждает мага менять позицию.' }),
  Object.freeze({ id: 'brute', category: 'enemy', title: 'Эфирный страж', description: 'Медленный противник с большим запасом прочности. Его подготовку к удару важно замечать заранее.' }),
  Object.freeze({ id: 'warden', category: 'enemy', title: 'Страж разлома', description: 'Редкий противник с несколькими рисунками атак. Его предупреждения задают безопасный момент для манёвра.' }),
]);
const VALID_CODEX_IDS = new Set(CODEX_ENTRIES.map((entry) => entry.id));
const DEFAULT_UPGRADES = Object.freeze({ vitality: 0, reservoir: 0, spellcraft: 0 });

const ACHIEVEMENTS = Object.freeze([
  Object.freeze({ id: 'first-step', title: 'Первый осколок', description: 'Заверши свой первый забег.', reward: 8, target: 1, progress: (state) => state.completedRuns, test: (state) => state.completedRuns >= 1 }),
  Object.freeze({ id: 'hunter', title: 'Охотник на сущности', description: 'Рассеяй 25 эфирных сущностей за все забеги.', reward: 10, target: 25, progress: (state) => state.totalKills, test: (state) => state.totalKills >= 25 }),
  Object.freeze({ id: 'warden-slayer', title: 'Победитель Стража', description: 'Одолей Стража разлома хотя бы один раз.', reward: 20, target: 1, progress: (state) => state.totalBossKills, test: (state) => state.totalBossKills >= 1 }),
  Object.freeze({ id: 'rift-explorer', title: 'За гранью десятой волны', description: 'Достигни десятой волны в одном забеге.', reward: 25, target: 10, progress: (state) => state.bestWave, test: (state) => state.bestWave >= 10 }),
  Object.freeze({ id: 'veteran', title: 'Ветеран разлома', description: 'Заверши пять забегов.', reward: 15, target: 5, progress: (state) => state.completedRuns, test: (state) => state.completedRuns >= 5 }),
]);
const VALID_ACHIEVEMENT_IDS = new Set(ACHIEVEMENTS.map((entry) => entry.id));

function nonNegativeInteger(value, fallback = 0) {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1_000_000_000, Math.floor(value)));
}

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

function createDefaultState() {
  return {
    version: STORAGE_VERSION,
    sigils: 0,
    bestScore: 0,
    completedRuns: 0,
    totalKills: 0,
    totalBossKills: 0,
    bestWave: 0,
    achievementUnlocked: [],
    upgrades: { ...DEFAULT_UPGRADES },
    codexUnlocked: ['ether-bolt', 'aether-nova'],
    settings: { soundEnabled: true, quality: 'medium', volume: 0.72 },
  };
}

export class MetaProgressionStore {
  constructor(storage = defaultStorage(), key = STORAGE_KEY) {
    if (storage !== null && (typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function')) {
      throw new TypeError('MetaProgressionStore requires a storage adapter');
    }
    if (typeof key !== 'string' || key.trim().length === 0) {
      throw new TypeError('MetaProgressionStore requires a non-empty storage key');
    }
    this.storage = storage;
    this.key = key;
    this.state = this.readState();
  }

  getSnapshot() {
    const upgrades = META_UPGRADES.map((definition) => {
      const rank = this.state.upgrades[definition.id] ?? 0;
      return {
        id: definition.id,
        title: definition.title,
        description: definition.description,
        rank,
        maxRank: definition.costs.length,
        nextCost: definition.costs[rank] ?? null,
      };
    });
    const achievements = ACHIEVEMENTS.map((achievement) => ({
      id: achievement.id,
      title: achievement.title,
      description: achievement.description,
      reward: achievement.reward,
      progress: Math.min(achievement.target, nonNegativeInteger(achievement.progress(this.state))),
      target: achievement.target,
      unlocked: this.state.achievementUnlocked.includes(achievement.id),
    }));
    const codex = CODEX_ENTRIES.map((entry) => {
      const discovered = this.state.codexUnlocked.includes(entry.id);
      return {
        id: entry.id,
        category: entry.category,
        title: discovered ? entry.title : 'Неизвестный фрагмент',
        description: discovered ? entry.description : 'Эта запись откроется после встречи с новой формой эфира.',
        discovered,
      };
    });
    return {
      sigils: this.state.sigils,
      bestScore: this.state.bestScore,
      completedRuns: this.state.completedRuns,
      totalKills: this.state.totalKills,
      totalBossKills: this.state.totalBossKills,
      bestWave: this.state.bestWave,
      achievements,
      settings: { ...this.state.settings },
      upgrades,
      codex,
    };
  }

  getStartingBonuses() {
    return {
      maxHealth: this.state.upgrades.vitality * 10,
      maxMana: this.state.upgrades.reservoir * 15,
      boltDamage: this.state.upgrades.spellcraft * 3,
    };
  }

  purchaseUpgrade(upgradeId) {
    const definition = META_UPGRADES.find((entry) => entry.id === upgradeId);
    if (!definition) return { ok: false, reason: 'unknown' };
    const rank = this.state.upgrades[upgradeId] ?? 0;
    const cost = definition.costs[rank];
    if (cost === undefined) return { ok: false, reason: 'maxed' };
    if (this.state.sigils < cost) return { ok: false, reason: 'insufficient' };
    this.state.sigils -= cost;
    this.state.upgrades[upgradeId] = rank + 1;
    this.persist();
    return { ok: true, reason: 'purchased' };
  }

  recordRun({ score = 0, kills = 0, bossKills = 0, wave = 0 } = {}) {
    const safeScore = nonNegativeInteger(score);
    const safeKills = nonNegativeInteger(kills);
    const safeBossKills = nonNegativeInteger(bossKills);
    const safeWave = nonNegativeInteger(wave);
    let reward = Math.floor(safeKills / 2) + Math.floor(Math.max(0, safeWave - 1) / 2);

    this.state.bestScore = Math.max(this.state.bestScore, safeScore);
    this.state.completedRuns += 1;
    this.state.totalKills += safeKills;
    this.state.totalBossKills += safeBossKills;
    this.state.bestWave = Math.max(this.state.bestWave, safeWave);

    for (const achievement of ACHIEVEMENTS) {
      if (this.state.achievementUnlocked.includes(achievement.id) || !achievement.test(this.state)) continue;
      this.state.achievementUnlocked.push(achievement.id);
      reward += achievement.reward;
    }

    this.state.sigils += reward;
    this.persist();
    return reward;
  }

  setBestScore(score) {
    const safeScore = nonNegativeInteger(score);
    if (safeScore <= this.state.bestScore) return false;
    this.state.bestScore = safeScore;
    this.persist();
    return true;
  }

  unlockCodexEntry(entryId) {
    if (!VALID_CODEX_IDS.has(entryId) || this.state.codexUnlocked.includes(entryId)) return false;
    this.state.codexUnlocked.push(entryId);
    this.persist();
    return true;
  }

  setSoundEnabled(enabled) {
    this.state.settings.soundEnabled = Boolean(enabled);
    this.persist();
  }

  setQuality(quality) {
    if (quality !== 'low' && quality !== 'medium' && quality !== 'high') return false;
    this.state.settings.quality = quality;
    this.persist();
    return true;
  }

  setVolume(volume) {
    if (!Number.isFinite(volume)) return false;
    this.state.settings.volume = Math.max(0, Math.min(1, volume));
    this.persist();
    return true;
  }

  readState() {
    const fallback = createDefaultState();
    if (!this.storage) return fallback;
    try {
      const raw = this.storage.getItem(this.key);
      if (raw === null) {
        const legacyBest = Number(this.storage.getItem('aetherfall-best') || 0);
        fallback.bestScore = nonNegativeInteger(legacyBest);
        return fallback;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fallback;
      if (parsed.version !== 0 && parsed.version !== 1 && parsed.version !== STORAGE_VERSION) return fallback;
      const sourceUpgrades = parsed.upgrades && typeof parsed.upgrades === 'object' ? parsed.upgrades : {};
      const sourceSettings = parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {};
      const sourceCodex = Array.isArray(parsed.codexUnlocked) ? parsed.codexUnlocked : [];
      return {
        version: STORAGE_VERSION,
        sigils: nonNegativeInteger(parsed.sigils ?? parsed.shards),
        bestScore: nonNegativeInteger(parsed.bestScore),
        completedRuns: nonNegativeInteger(parsed.completedRuns),
        totalKills: nonNegativeInteger(parsed.totalKills),
        totalBossKills: nonNegativeInteger(parsed.totalBossKills),
        bestWave: nonNegativeInteger(parsed.bestWave),
        achievementUnlocked: [...new Set(
          (Array.isArray(parsed.achievementUnlocked) ? parsed.achievementUnlocked : [])
            .filter((id) => VALID_ACHIEVEMENT_IDS.has(id)),
        )],
        upgrades: {
          vitality: Math.min(3, nonNegativeInteger(sourceUpgrades.vitality)),
          reservoir: Math.min(3, nonNegativeInteger(sourceUpgrades.reservoir)),
          spellcraft: Math.min(3, nonNegativeInteger(sourceUpgrades.spellcraft)),
        },
        codexUnlocked: [...new Set(['ether-bolt', 'aether-nova', ...sourceCodex.filter((id) => VALID_CODEX_IDS.has(id))])],
        settings: {
          soundEnabled: sourceSettings.soundEnabled !== false,
          quality: sourceSettings.quality === 'low' || sourceSettings.quality === 'high' ? sourceSettings.quality : 'medium',
          volume: Number.isFinite(sourceSettings.volume) ? Math.max(0, Math.min(1, sourceSettings.volume)) : 0.72,
        },
      };
    } catch {
      return fallback;
    }
  }

  persist() {
    if (!this.storage) return false;
    try {
      this.storage.setItem(this.key, JSON.stringify(this.state));
      return true;
    } catch {
      return false;
    }
  }
}
