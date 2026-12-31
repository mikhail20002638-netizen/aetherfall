export const RUNE_CATALOG = Object.freeze([
  Object.freeze({
    id: 'forked-formula',
    name: 'Раздвоенная формула',
    description: 'Выпускает ещё два снаряда веером.',
    effects: Object.freeze({ extraShots: 2, spreadRadians: 0.16 }),
  }),
  Object.freeze({
    id: 'seeking-glyph',
    name: 'Самонаведение',
    description: 'Снаряды мягко корректируют траекторию к ближайшей сущности.',
    effects: Object.freeze({ homingStrength: 4.2 }),
  }),
  Object.freeze({
    id: 'vampiric-edge',
    name: 'Вампирская грань',
    description: 'Возвращает 6% нанесённого урона в здоровье.',
    effects: Object.freeze({ lifeSteal: 0.06 }),
  }),
  Object.freeze({
    id: 'gravity-core',
    name: 'Грави-ядро',
    description: 'Попадание стягивает ближайших врагов к месту удара.',
    effects: Object.freeze({ pullRadius: 2.6 }),
  }),
  Object.freeze({
    id: 'giantism',
    name: 'Гигантизм',
    description: 'Увеличивает урон и размер снарядов, слегка снижая их скорость.',
    effects: Object.freeze({ damageMultiplier: 1.32, radiusMultiplier: 1.38, speedMultiplier: 0.86 }),
  }),
  Object.freeze({
    id: 'quick-weave',
    name: 'Быстрое плетение',
    description: 'Сокращает перезарядку заклинания на 14%.',
    effects: Object.freeze({ cooldownMultiplier: 0.86 }),
  }),
  Object.freeze({
    id: 'echo-formula',
    name: 'Эхо формулы',
    description: 'Через 0,6 секунды повторяет выпуск снаряда с 62% исходного урона.',
    supportedSlots: Object.freeze(['bolt']),
    effects: Object.freeze({ echoDelay: 0.6, echoDamageMultiplier: 0.62 }),
  }),
  Object.freeze({
    id: 'ember-transmutation',
    name: 'Огненное превращение',
    description: 'Преобразует стихию выбранного заклинания в огонь.',
    effects: Object.freeze({ elementOverride: 'fire' }),
  }),
  Object.freeze({
    id: 'frost-transmutation',
    name: 'Ледяное превращение',
    description: 'Преобразует стихию выбранного заклинания в лёд.',
    effects: Object.freeze({ elementOverride: 'frost' }),
  }),
  Object.freeze({
    id: 'storm-transmutation',
    name: 'Грозовое превращение',
    description: 'Преобразует стихию выбранного заклинания в молнию.',
    effects: Object.freeze({ elementOverride: 'storm' }),
  }),
  Object.freeze({
    id: 'void-transmutation',
    name: 'Бездонное превращение',
    description: 'Преобразует стихию выбранного заклинания в бездну.',
    effects: Object.freeze({ elementOverride: 'void' }),
  }),
]);

export const RUNE_BY_ID = Object.freeze(
  Object.fromEntries(RUNE_CATALOG.map((rune) => [rune.id, rune])),
);

export const RUNE_SLOT_LIMIT = 3;
