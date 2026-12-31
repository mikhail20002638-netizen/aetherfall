/**
 * Resolves one attack against one target at most once.
 * Weak references keep per-target hit history collectible after entities and
 * pooled projectiles leave the run.
 */
export class DamageSystem {
  constructor() {
    this.attackTokensByTarget = new WeakMap();
  }

  createAttackToken() {
    return {};
  }

  apply(target, amount, attackToken) {
    if (
      target === null ||
      typeof target !== 'object' ||
      !Number.isFinite(target.health) ||
      target.health <= 0 ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      attackToken === null ||
      (typeof attackToken !== 'object' && typeof attackToken !== 'function')
    ) {
      return false;
    }

    let seenTokens = this.attackTokensByTarget.get(target);
    if (!seenTokens) {
      seenTokens = new WeakSet();
      this.attackTokensByTarget.set(target, seenTokens);
    }
    if (seenTokens.has(attackToken)) return false;

    seenTokens.add(attackToken);
    target.health = Math.max(0, target.health - amount);
    return true;
  }
}
