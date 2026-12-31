# AETHERFALL — Эфирный Разлом

3D Action-RPG / Roguelite о маге, который исследует разлом между мирами.

## Первый игровой срез

- Атмосферная 3D-арена: обсидиан, светящиеся кристаллы, руины, туман и частицы.
- Маг с анимированным эфирным ядром и посохом.
- WASD / стрелки для движения, мышь для прицеливания, ЛКМ или Пробел для импульса, Shift для рывка.
- Противники преследуют героя и предупреждают о своей атаке до её выполнения.
- Пять игровых школ магии: Пиромант, Владыка Инея, Архимаг Бури, Жнец Костей и Хрономант.
- Пять боевых стихий и шесть комбинационных реакций: горение, замедление, проклятие, оглушение, плазменная дуга и другие сочетания.
- Два настраиваемых заклинания с тремя ячейками рун каждое: веер, самонаведение, вампиризм, гравитация, гигантизм, ускоренное плетение и превращение стихии.
- Комбо-ранг D–SSS усиливает урон; у Пироманта есть перегрев, у Некроманта — два атакующих духа, у Хрономанта — трёхсекундный откат позиции и здоровья.
- Пулы стихийных эффектов: шлейфы, энергетические кольца, ледяные пики, огненный осколок и дуги молний.
- Базовый ввод с Xbox/PlayStation-геймпадов: левый стик — движение, правый — прицеливание, кнопки A/B/X/Y — импульс/новая/рывок/откат.
- Волны, уровни, выбор улучшений, здоровье, мана, пауза, поражение и возврат в главное меню.
- Постоянная прогрессия: печати эфира, три ветки улучшений, магазин, открываемый Кодекс и достижения с одноразовыми наградами.
- Сохранение рекорда и профиля, достижений и настроек, выбор качества графики, необязательный bloom и регулировка громкости.
- Интерфейс и внутриигровые сообщения на русском языке; словари RU/EN подготовлены для локализации.

## Технологии

- React 19 + TypeScript strict
- Vite 8
- Three.js
- Tailwind CSS 4
- lucide-react

## Запуск

Требуется Node.js 20.19+ или 22.12+.

```bash
npm ci
npm run dev
```

Production-проверка:

```bash
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run preview
```

## Windows desktop application

AETHERFALL can run as a frameless Electron desktop app. Development still uses Vite:

```bash
npm ci
npm run desktop:dev
```

Create the Windows installer and portable executable on a Windows machine:

```bash
npm run dist:win
```

The build produces `release/AETHERFALL-Setup.exe` and `release/AETHERFALL-Portable.exe`. GitHub Actions also builds these packages from **Actions → Build Windows desktop packages → Run workflow**, or when a `v*` tag is pushed. Tag builds attach both executables to a GitHub Release.

Desktop saves are stored in `%APPDATA%/Aetherfall/save.json`, with a recovery copy in `%APPDATA%/Aetherfall/save.bak`. Browser development keeps using localStorage.

The desktop window has no browser frame or menu. F11 toggles fullscreen, Esc controls the game pause, and Alt+F4 closes the app. Resolution presets are available in the in-game settings.

## Browser smoke tests

`npm run test:e2e` запускает Chromium через Playwright. Проверяются WebGL canvas, экраны магазина/Кодекса/достижений/настроек, сохранение настроек после перезагрузки, пауза, возврат к игре и мобильная ширина.

## Управление

| Действие | Клавиши |
| --- | --- |
| Движение | WASD / стрелки |
| Эфирный импульс | ЛКМ / Пробел |
| Рывок | Shift |
| Пауза | Esc |
| Перемотка Хрономанта | Q |
| Геймпад | Левый стик — движение; правый — прицеливание; A/B/X/Y — способности |

## Классы и руны

На главном экране открой **«Маги и руны»**. Выбор школы магии сохраняется, а у каждого из двух активных заклинаний есть отдельные три слота. Переключение класса меняет базовые характеристики и стихии. Руна превращения заменяет стихию только у выбранного заклинания.

## Архитектура

Игровой цикл, сцена Three.js, сущности, снаряды, AI и коллизии изолированы в `src/game/`.
React управляет HUD, меню и паузой. Движок отправляет снимки состояния с ограниченной частотой и отдельные мгновенные события интерфейса.

## Деплой

GitHub Actions при каждом push в `main` проверяет типы, выполняет unit-тесты и production-сборку, затем загружает Pages-артефакт.
Чтобы включить реальную публикацию, открой **Settings → Pages** и выбери **GitHub Actions** в качестве источника публикации. Пока Pages не включён, deploy корректно пропускается, а статус сборки и тестов остаётся отдельным.

Vercel: команда сборки — `npm run build`, каталог — `dist`.
