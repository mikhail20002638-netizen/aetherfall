const ruMessages = {
  title: 'AETHERFALL',
  subtitle: 'Эфирный Разлом',
  start: 'Войти в разлом',
  resume: 'Продолжить',
  restart: 'Начать заново',
  pause: 'Пауза',
  gameOver: 'Свет угасает',
  score: 'Осколки',
  wave: 'Волна',
  health: 'Жизненная сила',
  mana: 'Эфир',
  move: 'Движение',
  cast: 'Эфирный импульс',
  dash: 'Рывок',
  pauseHint: 'Пауза',
  objective: 'Удерживай равновесие между мирами.',
  controls: 'Управление',
  best: 'Лучший результат',
} as const;

const enMessages = {
  title: 'AETHERFALL',
  subtitle: 'The Aether Rift',
  start: 'Enter the Rift',
  resume: 'Resume',
  restart: 'Restart run',
  pause: 'Paused',
  gameOver: 'The light fades',
  score: 'Shards',
  wave: 'Wave',
  health: 'Vitality',
  mana: 'Aether',
  move: 'Move',
  cast: 'Aether Bolt',
  dash: 'Dash',
  pauseHint: 'Pause',
  objective: 'Keep the balance between worlds.',
  controls: 'Controls',
  best: 'Best score',
} satisfies Record<keyof typeof ruMessages, string>;

export const locales = Object.freeze({ ru: ruMessages, en: enMessages });
export const ru = locales.ru;
