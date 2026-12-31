import { CODEX_ENTRIES } from './CodexCatalog.js';
import { META_UPGRADE_CATALOG } from './MetaUpgradeCatalog.js';

export class MetaProgressionSystem {
  constructor(saveSystem) {
    if (!saveSystem || typeof saveSystem.load !== 'function' || typeof saveSystem.save !== 'function') {
      throw new TypeError('MetaProgressionSystem requires a GameSaveSystem');
    }
    this.saveSystem = saveSystem;
    this.data = saveSystem.load();
    this.codexIds = new Set(CODEX_ENTRIES.map((entry) => entry.id));
    this.upgradesById = new Map(META_UPGRADE_CATALOG.map((entry) => [entry.id, entry]));
  }

  recordBestScore(score) {
    if (!Number.isFinite(score) || score <= this.data.bestScore) return false;
    this.data.bestScore = Math.floor(score);
    this.persist();
    return true;
  }

  recordRunEnd({ score, wave, bossesDefeated = 0, enemiesDefeated = 0 }) {
    const safeScore = Number.isFinite(score) ? Math.max(0, Math.floor(score)) : 0;
    const banked = Math.floor(safeScore / 5);
    this.data.metaCurrency += banked;
    this.data.stats.totalRuns += 1;
    this.data.stats.highestWave = Math.max(
      this.data.stats.highestWave,
      Number.isFinite(wave) ? Math.max(0, Math.floor(wave)) : 0,
    );
    this.data.stats.bossesDefeated += Math.max(0, Math.floor(bossesDefeated));
    this.data.stats.enemiesDefeated += Math.max(0, Math.floor(enemiesDefeated));
    this.persist();
    return banked;
  }

  unlockCodexEntry(entryId) {
    if (!this.codexIds.has(entryId) || this.data.codexEntries.includes(entryId)) return false;
    this.data.codexEntries.push(entryId);
    this.persist();
    return true;
  }

  setSoundEnabled(enabled) {
    if (this.data.settings.soundEnabled === Boolean(enabled)) return false;
    this.data.settings.soundEnabled = Boolean(enabled);
    this.persist();
    return true;
  }

  purchaseUpgrade(upgradeId) {
    const definition = this.upgradesById.get(upgradeId);
    if (!definition) return null;
    const currentLevel = this.data.permanentUpgrades[upgradeId];
    if (currentLevel >= definition.maxLevel) {
      return { success: false, reason: 'max-level', cost: 0, level: currentLevel };
    }
    const cost = definition.baseCost + currentLevel * definition.costStep;
    if (this.data.metaCurrency < cost) {
      return { success: false, reason: 'insufficient-funds', cost, level: currentLevel };
    }
    this.data.metaCurrency -= cost;
    this.data.permanentUpgrades[upgradeId] = currentLevel + 1;
    this.persist();
    return {
      success: true,
      reason: 'purchased',
      cost,
      level: this.data.permanentUpgrades[upgradeId],
    };
  }

  getPermanentBonuses() {
    return {
      maxHealth: this.data.permanentUpgrades.vitality * 10,
      maxMana: this.data.permanentUpgrades.reservoir * 10,
      manaRegeneration: this.data.permanentUpgrades.flow * 0.5,
    };
  }

  getSnapshot() {
    return {
      metaCurrency: this.data.metaCurrency,
      bestScore: this.data.bestScore,
      permanentUpgrades: { ...this.data.permanentUpgrades },
      codexEntries: [...this.data.codexEntries],
      soundEnabled: this.data.settings.soundEnabled,
      stats: { ...this.data.stats },
    };
  }

  getBestScore() {
    return this.data.bestScore;
  }

  getSoundEnabled() {
    return this.data.settings.soundEnabled;
  }

  getUpgradeLevel(upgradeId) {
    return this.data.permanentUpgrades[upgradeId] ?? 0;
  }

  persist() {
    this.saveSystem.save(this.data);
  }
}
