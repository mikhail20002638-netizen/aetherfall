const TIMER_EPSILON = 1e-6;

export const ENEMY_AI_PHASE = Object.freeze({
  APPROACH: 'approach',
  WINDUP: 'windup',
  STRIKE: 'strike',
  RECOVER: 'recover',
  STUNNED: 'stunned',
  DEFEATED: 'defeated',
});

/**
 * Data-driven finite-state machine for an enemy attack cycle.
 * The caller owns movement and world-space telegraph placement.
 */
export class EnemyAISystem {
  createState(archetype, initialCooldown = 0) {
    if (!archetype || !Number.isFinite(archetype.attackRange) || archetype.attackRange <= 0) {
      throw new TypeError('EnemyAI requires a valid archetype');
    }
    return {
      archetype,
      phase: ENEMY_AI_PHASE.APPROACH,
      timer: 0,
      attackCooldown: Math.max(0, initialCooldown),
      attackTargetX: 0,
      attackTargetZ: 0,
      attackRadius: archetype.attackRadius,
      attackDamage: archetype.damage,
      attackNumber: 0,
      hasAttackTarget: false,
      strikeResolved: false,
    };
  }

  update(state, deltaSeconds, targetDistance) {
    if (!state || !Number.isFinite(deltaSeconds) || deltaSeconds < 0 ||
        !Number.isFinite(targetDistance) || targetDistance < 0) {
      throw new TypeError('EnemyAI update values must be finite and delta non-negative');
    }
    if (state.phase === ENEMY_AI_PHASE.DEFEATED) return null;
    if (state.phase === ENEMY_AI_PHASE.STUNNED) {
      state.timer = Math.max(0, state.timer - deltaSeconds);
      if (state.timer <= TIMER_EPSILON) {
        state.phase = ENEMY_AI_PHASE.APPROACH;
        state.attackCooldown = Math.max(state.attackCooldown, 0.25);
        state.hasAttackTarget = false;
        return ENEMY_AI_PHASE.APPROACH;
      }
      return null;
    }

    if (state.phase === ENEMY_AI_PHASE.APPROACH) {
      const remainingCooldown = state.attackCooldown - deltaSeconds;
      state.attackCooldown = remainingCooldown <= TIMER_EPSILON ? 0 : remainingCooldown;
      if (targetDistance <= state.archetype.attackRange && state.attackCooldown <= 0) {
        state.phase = ENEMY_AI_PHASE.WINDUP;
        const useSecondary = state.archetype.id === 'warden' &&
          state.attackNumber % 2 === 1 &&
          state.archetype.secondaryAttackRadius !== undefined;
        state.attackRadius = useSecondary
          ? state.archetype.secondaryAttackRadius
          : state.archetype.attackRadius;
        state.attackDamage = useSecondary
          ? (state.archetype.secondaryDamage ?? state.archetype.damage)
          : state.archetype.damage;
        state.timer = useSecondary
          ? (state.archetype.secondaryTelegraphSeconds ?? state.archetype.telegraphSeconds)
          : state.archetype.telegraphSeconds;
        state.attackNumber += 1;
        state.hasAttackTarget = false;
        state.strikeResolved = false;
        return ENEMY_AI_PHASE.WINDUP;
      }
      return null;
    }

    const remainingTime = state.timer - deltaSeconds;
    state.timer = remainingTime <= TIMER_EPSILON ? 0 : remainingTime;
    if (state.timer > 0) return null;

    if (state.phase === ENEMY_AI_PHASE.WINDUP) {
      state.phase = ENEMY_AI_PHASE.STRIKE;
      state.timer = state.archetype.strikeSeconds;
      if (!state.strikeResolved) {
        state.strikeResolved = true;
        return ENEMY_AI_PHASE.STRIKE;
      }
      return null;
    }

    if (state.phase === ENEMY_AI_PHASE.STRIKE) {
      state.phase = ENEMY_AI_PHASE.RECOVER;
      state.timer = state.archetype.recoverySeconds;
      return ENEMY_AI_PHASE.RECOVER;
    }

    if (state.phase === ENEMY_AI_PHASE.RECOVER) {
      state.phase = ENEMY_AI_PHASE.APPROACH;
      state.attackCooldown = state.archetype.attackCooldown;
      return ENEMY_AI_PHASE.APPROACH;
    }
    return null;
  }

  reset(state, initialCooldown = 0) {
    state.phase = ENEMY_AI_PHASE.APPROACH;
    state.timer = 0;
    state.attackCooldown = Math.max(0, initialCooldown);
    state.attackTargetX = 0;
    state.attackTargetZ = 0;
    state.attackRadius = state.archetype.attackRadius;
    state.attackDamage = state.archetype.damage;
    state.attackNumber = 0;
    state.hasAttackTarget = false;
    state.strikeResolved = false;
  }

  stun(state, durationSeconds) {
    if (!state || state.phase === ENEMY_AI_PHASE.DEFEATED || !Number.isFinite(durationSeconds) || durationSeconds <= 0) return false;
    state.phase = ENEMY_AI_PHASE.STUNNED;
    state.timer = Math.max(state.timer, durationSeconds);
    state.hasAttackTarget = false;
    state.strikeResolved = true;
    return true;
  }

  defeat(state) {
    state.phase = ENEMY_AI_PHASE.DEFEATED;
    state.timer = 0;
    state.hasAttackTarget = false;
    state.strikeResolved = true;
  }
}
