export const ETHER_BOLT = Object.freeze({
  kind: 'projectile',
  id: 'ether-bolt',
  manaCost: 18,
  cooldownSeconds: 0.31,
  damage: 38,
  speed: 18,
  radius: 0.17,
  lifetimeSeconds: 1.35,
});

export const AETHER_NOVA = Object.freeze({
  kind: 'area',
  id: 'aether-nova',
  manaCost: 36,
  cooldownSeconds: 4.8,
  damage: 52,
  radius: 5.1,
  effectDurationSeconds: 0.46,
});
