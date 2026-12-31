const REACTIONS = Object.freeze({
  'fire:frost': Object.freeze({ id: 'thermal-shock', name: 'Термический разлом', damage: 23, stunSeconds: 0, message: 'Огонь и лёд вызвали термический разлом!' }),
  'fire:storm': Object.freeze({ id: 'plasma-arc', name: 'Плазменная дуга', damage: 20, stunSeconds: 0.18, message: 'Огонь и молния создали плазменную дугу!' }),
  'fire:void': Object.freeze({ id: 'soul-flame', name: 'Пламя души', damage: 18, stunSeconds: 0, message: 'Проклятие вспыхнуло пламенем души!' }),
  'frost:storm': Object.freeze({ id: 'superconductor', name: 'Сверхпроводимость', damage: 19, stunSeconds: 0.62, message: 'Лёд и молния остановили сущность!' }),
  'frost:void': Object.freeze({ id: 'brittle-curse', name: 'Хрупкое проклятие', damage: 25, stunSeconds: 0, message: 'Проклятая броня стала хрупкой!' }),
  'storm:void': Object.freeze({ id: 'rift-surge', name: 'Всплеск разлома', damage: 24, stunSeconds: 0.22, message: 'Молния перегрузила разлом внутри цели!' }),
});

function reactionKey(first, second) {
  return first < second ? first + ':' + second : second + ':' + first;
}

function createState() {
  return {
    element: null,
    expiresAt: 0,
    burnRemaining: 0,
    burnAccumulator: 0,
    burnDamage: 4.5,
    slowedUntil: 0,
    stunnedUntil: 0,
    cursedUntil: 0,
    reactionLockUntil: 0,
  };
}

export class ElementalCombatSystem {
  constructor() {
    this.states = new WeakMap();
  }

  apply(target, element, now) {
    if (!target || typeof target !== 'object' || !['fire', 'frost', 'storm', 'void', 'time'].includes(element) || !Number.isFinite(now)) {
      return null;
    }
    let state = this.states.get(target);
    if (!state) {
      state = createState();
      this.states.set(target, state);
    }

    let reaction = null;
    if (
      state.element &&
      state.element !== element &&
      state.expiresAt > now &&
      state.reactionLockUntil <= now
    ) {
      reaction = REACTIONS[reactionKey(state.element, element)] ?? null;
      if (reaction) {
        state.reactionLockUntil = now + 1.2;
        state.stunnedUntil = Math.max(state.stunnedUntil, now + reaction.stunSeconds);
      }
    }

    state.element = element;
    state.expiresAt = now + (element === 'frost' ? 2.4 : element === 'time' ? 1.8 : 3.2);
    if (element === 'fire') {
      state.burnRemaining = Math.max(state.burnRemaining, 2.4);
      state.burnDamage = 4.5;
    } else if (element === 'frost' || element === 'time') {
      state.slowedUntil = Math.max(state.slowedUntil, now + (element === 'time' ? 1.8 : 2.4));
    } else if (element === 'void') {
      state.cursedUntil = Math.max(state.cursedUntil, now + 3.2);
    }
    return reaction;
  }

  tick(target, deltaSeconds) {
    if (!target || typeof target !== 'object' || !Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return 0;
    const state = this.states.get(target);
    if (!state || state.burnRemaining <= 0) return 0;
    const activeDelta = Math.min(deltaSeconds, state.burnRemaining);
    state.burnRemaining = Math.max(0, state.burnRemaining - activeDelta);
    state.burnAccumulator += activeDelta;
    let damage = 0;
    while (state.burnAccumulator >= 0.5) {
      state.burnAccumulator -= 0.5;
      damage += state.burnDamage;
    }
    return damage;
  }

  getMovementMultiplier(target, now) {
    const state = target && typeof target === 'object' ? this.states.get(target) : null;
    if (!state) return 1;
    if (state.stunnedUntil > now) return 0;
    if (state.slowedUntil > now) return 0.55;
    return 1;
  }

  getDamageTakenMultiplier(target, now) {
    const state = target && typeof target === 'object' ? this.states.get(target) : null;
    return state && state.cursedUntil > now ? 1.18 : 1;
  }

  clear() {
    this.states = new WeakMap();
  }
}
