const CHOICE_COUNT = 3;

export class RunProgressionSystem {
  constructor(upgradeCatalog, random = Math.random) {
    if (!Array.isArray(upgradeCatalog) || upgradeCatalog.length < CHOICE_COUNT) {
      throw new TypeError('Progression requires at least three upgrade definitions');
    }
    if (typeof random !== 'function') throw new TypeError('Progression random source must be a function');
    this.upgradeCatalog = upgradeCatalog;
    this.random = random;
    this.reset();
  }

  reset() {
    this.level = 1;
    this.experience = 0;
    this.experienceToNext = 100;
    this.pendingLevelUps = 0;
    this.currentChoices = [];
    this.stacks = new Map();
    this.experienceGainMultiplier = 1;
  }

  gainExperience(amount) {
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    this.experience += amount * this.experienceGainMultiplier;
    let levelsGained = 0;
    while (this.experience >= this.experienceToNext) {
      this.experience -= this.experienceToNext;
      this.level += 1;
      this.experienceToNext = Math.floor(100 + (this.level - 1) * 35);
      this.pendingLevelUps += 1;
      levelsGained += 1;
    }
    if (this.pendingLevelUps > 0 && this.currentChoices.length === 0) this.rollChoices();
    return levelsGained;
  }

  choose(upgradeId) {
    const chosen = this.currentChoices.find((entry) => entry.id === upgradeId);
    if (!chosen || this.pendingLevelUps <= 0) return null;
    const stacks = (this.stacks.get(upgradeId) ?? 0) + 1;
    if (stacks > chosen.maxStacks) return null;
    this.stacks.set(upgradeId, stacks);
    if (upgradeId === 'arcane-bounty') this.experienceGainMultiplier += 0.15;
    this.pendingLevelUps -= 1;
    this.currentChoices = [];
    if (this.pendingLevelUps > 0) this.rollChoices();
    return chosen;
  }

  getChoices() {
    return this.currentChoices.map((choice) => ({
      id: choice.id,
      name: choice.name,
      description: choice.description,
    }));
  }

  getSnapshot() {
    return {
      level: this.level,
      experience: this.experience,
      experienceToNext: this.experienceToNext,
      upgradeChoices: this.getChoices(),
    };
  }

  getStackCount(upgradeId) {
    return this.stacks.get(upgradeId) ?? 0;
  }

  rollChoices() {
    const available = this.upgradeCatalog.filter(
      (upgrade) => (this.stacks.get(upgrade.id) ?? 0) < upgrade.maxStacks,
    );
    const choiceCount = Math.min(CHOICE_COUNT, available.length);
    const choices = [];
    while (choices.length < choiceCount) {
      const raw = this.random();
      const normalized = Number.isFinite(raw) ? Math.max(0, Math.min(0.999999999, raw)) : 0;
      const index = Math.floor(normalized * available.length);
      choices.push(available.splice(index, 1)[0]);
    }
    this.currentChoices = choices;
  }
}
