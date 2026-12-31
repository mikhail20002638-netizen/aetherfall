export const META_UPGRADE_CATALOG = Object.freeze([
  Object.freeze({
    id: 'vitality',
    name: 'Печать стойкости',
    description: 'Постоянно увеличивает максимальное здоровье на 10.',
    effectLabel: '+10 к максимуму здоровья за уровень',
    baseCost: 20,
    costStep: 12,
    maxLevel: 3,
  }),
  Object.freeze({
    id: 'reservoir',
    name: 'Резервуар хранителя',
    description: 'Постоянно увеличивает максимальный запас маны на 10.',
    effectLabel: '+10 к максимуму маны за уровень',
    baseCost: 22,
    costStep: 14,
    maxLevel: 3,
  }),
  Object.freeze({
    id: 'flow',
    name: 'Поток вечности',
    description: 'Постоянно ускоряет восстановление маны.',
    effectLabel: '+0,5 маны в секунду за уровень',
    baseCost: 25,
    costStep: 16,
    maxLevel: 3,
  }),
]);
