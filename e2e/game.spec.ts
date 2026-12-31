import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto('/');
  await expect(page).toHaveTitle(/AETHERFALL — Эфирный Разлом/);
  await expect(page.locator('canvas.world-renderer')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Войти в разлом' })).toBeVisible();
  test.info().annotations.push({
    type: 'runtime-errors',
    description: 'Unexpected page errors are checked by the final assertion in each test.',
  });
  (page as typeof page & { __pageErrors?: string[] }).__pageErrors = pageErrors;
});

async function expectNoPageErrors(page: import('@playwright/test').Page): Promise<void> {
  const errors = (page as typeof page & { __pageErrors?: string[] }).__pageErrors ?? [];
  expect(errors, 'The page should not emit uncaught JavaScript errors').toEqual([]);
}

test('loads the 3D scene and navigates to all persistent menu panels', async ({ page }) => {
  const canvas = page.locator('canvas.world-renderer');
  await expect(canvas).toBeVisible();
  await expect.poll(async () => canvas.evaluate((element: HTMLCanvasElement) => element.width)).toBeGreaterThan(0);
  await expect.poll(async () => canvas.evaluate((element: HTMLCanvasElement) => element.height)).toBeGreaterThan(0);

  await page.getByRole('button', { name: 'Лавка Хранителя' }).click();
  await expect(page.getByRole('heading', { name: 'Лавка Хранителя' })).toBeVisible();
  await expect(page.locator('.meta-upgrade-tile')).toHaveCount(3);
  await page.getByRole('button', { name: 'Вернуться в главное меню' }).click();

  await page.getByRole('button', { name: 'Кодекс' }).click();
  await expect(page.getByRole('heading', { name: 'Кодекс' })).toBeVisible();
  await expect(page.locator('.codex-entry')).toHaveCount(5);
  await page.getByRole('button', { name: 'Вернуться в главное меню' }).click();

  await page.getByRole('button', { name: 'Достижения' }).click();
  await expect(page.getByRole('heading', { name: 'Достижения' })).toBeVisible();
  await expect(page.locator('.achievement-card')).toHaveCount(5);
  await page.getByRole('button', { name: 'Вернуться в главное меню' }).click();

  await page.getByRole('button', { name: 'Настройки' }).click();
  await expect(page.getByRole('heading', { name: 'Настройки' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Низкое' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Среднее' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Высокое' })).toBeVisible();
  await expect(page.getByRole('slider', { name: 'Громкость звуковых эффектов' })).toBeVisible();

  await expectNoPageErrors(page);
});

test('persists graphics and sound settings across a page reload', async ({ page }) => {
  test.setTimeout(90_000);

  await test.step('Open settings and select the high graphics preset', async () => {
    await page.getByRole('button', { name: 'Настройки' }).click();
    await page.getByRole('button', { name: 'Высокое' }).click();
    await expect(page.getByRole('button', { name: 'Высокое' })).toHaveAttribute('aria-pressed', 'true');
  });

  await test.step('Disable sound and verify both settings reached persistent storage', async () => {
    await page.locator('.settings-sound-toggle').click();
    await expect(page.locator('.settings-sound-toggle')).toHaveText('Включить звуковые эффекты');

    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('aetherfall-meta') ?? '{}'));
    expect(saved.settings.quality).toBe('high');
    expect(saved.settings.soundEnabled).toBe(false);
  });

  await test.step('Reload and verify the saved settings are restored in the UI', async () => {
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 45_000 });
    await expect(page.getByRole('button', { name: 'Войти в разлом' })).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Настройки' }).click();
    await expect(page.getByRole('button', { name: 'Высокое' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.settings-sound-toggle')).toHaveText('Включить звуковые эффекты');
  });

  await expectNoPageErrors(page);
});

test('starts a run, pauses, changes settings without resuming, then resumes cleanly', async ({ page }) => {
  await page.getByRole('button', { name: 'Войти в разлом' }).click();
  await expect(page.getByRole('button', { name: 'Пауза' })).toBeVisible();

  // Let at least several simulation frames run before the first pause.
  await page.waitForTimeout(400);
  await expectNoPageErrors(page);

  await page.mouse.click(900, 450, { button: 'right' });
  await expect(page.locator('.toast')).toContainText('Эфирный импульс', { timeout: 5_000 });
  await expectNoPageErrors(page);

  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Пауза' })).toBeVisible();

  await page.getByRole('button', { name: 'Настройки' }).click();
  await expect(page.getByRole('heading', { name: 'Настройки' })).toBeVisible();
  await page.getByRole('button', { name: 'Низкое' }).click();
  await expect(page.getByRole('button', { name: 'Низкое' })).toHaveAttribute('aria-pressed', 'true');

  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Пауза' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Настройки' })).toHaveCount(0);
  await expectNoPageErrors(page);
});

test('title screen and in-run HUD fit standard desktop resolutions', async ({ page }) => {
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
  ]) {
    await page.setViewportSize(viewport);
    const title = page.locator('.intro-screen');
    const titleBounds = await title.boundingBox();
    expect(titleBounds).not.toBeNull();
    expect(titleBounds!.x).toBeGreaterThanOrEqual(0);
    expect(titleBounds!.y).toBeGreaterThanOrEqual(0);
    expect(titleBounds!.x + titleBounds!.width).toBeLessThanOrEqual(viewport.width);
    expect(titleBounds!.y + titleBounds!.height).toBeLessThanOrEqual(viewport.height);

    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth > window.innerWidth ||
      document.documentElement.scrollHeight > window.innerHeight
    );
    expect(overflow).toBe(false);
  }

  await page.getByRole('button', { name: 'Войти в разлом' }).click();
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
  ]) {
    await page.setViewportSize(viewport);
    const hud = page.locator('.hud');
    const skillBar = page.locator('.skill-bar');
    const hudBounds = await hud.boundingBox();
    const skillBounds = await skillBar.boundingBox();
    expect(hudBounds).not.toBeNull();
    expect(skillBounds).not.toBeNull();
    expect(hudBounds!.x).toBeGreaterThanOrEqual(0);
    expect(hudBounds!.x + hudBounds!.width).toBeLessThanOrEqual(viewport.width);
    expect(skillBounds!.x).toBeGreaterThanOrEqual(0);
    expect(skillBounds!.x + skillBounds!.width).toBeLessThanOrEqual(viewport.width);
    expect(skillBounds!.y + skillBounds!.height).toBeLessThanOrEqual(viewport.height);
  }

  await expectNoPageErrors(page);
});

test('menu panels fit a narrow mobile viewport without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Достижения' }).click();
  await expect(page.getByRole('heading', { name: 'Достижения' })).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  await expectNoPageErrors(page);
});

test('selects a mage, equips three runes including echo, and carries the chosen identity into a run', async ({ page }) => {
  test.setTimeout(90_000);
  await page.getByRole('button', { name: 'Маги и руны' }).click();
  await expect(page.getByRole('heading', { name: 'Классы и руны' })).toBeVisible();
  await expect(page.locator('.class-choice')).toHaveCount(5);

  const frostMage = page.locator('.class-choice').filter({ hasText: 'Владыка Инея' });
  await frostMage.click();
  await expect(frostMage).toHaveAttribute('aria-pressed', 'true');

  const boltSlot = page.locator('.rune-slot-panel').first();
  await boltSlot.getByRole('button', { name: /Раздвоенная формула/ }).click();
  await boltSlot.getByRole('button', { name: /Самонаведение/ }).click();
  await boltSlot.getByRole('button', { name: /Эхо формулы/ }).click();
  await expect(boltSlot.locator('.rune-slot-selected')).toContainText('Эхо формулы');
  await expect(boltSlot.locator('.rune-slot-heading')).toContainText('3 / 3');
  await expect(boltSlot.getByRole('button', { name: /Грави-ядро/ })).toBeDisabled();

  await page.reload();
  await page.getByRole('button', { name: 'Маги и руны' }).click();
  await expect(page.locator('.class-choice').filter({ hasText: 'Владыка Инея' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.rune-slot-panel').first().locator('.rune-slot-heading')).toContainText('3 / 3');
  await expect(page.locator('.rune-slot-panel').first().locator('.rune-slot-selected')).toContainText('Эхо формулы');
  await page.getByRole('button', { name: 'Вернуться в главное меню' }).click();
  await page.getByRole('button', { name: 'Войти в разлом' }).click();
  await expect(page.locator('.combat-status-heading')).toContainText('Владыка Инея');
  await expect(page.locator('.combo-rank')).toHaveText('D');
  await page.waitForTimeout(250);
  await expectNoPageErrors(page);
});

test('Chronomancer rewinds after a full three seconds of recorded simulation', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.locator('.secondary-button').filter({ hasText: 'Настройки' }).click();
  await page.locator('.quality-option').first().click();
  await page.getByRole('button', { name: 'Вернуться в главное меню' }).click();
  await page.getByRole('button', { name: 'Маги и руны' }).click();
  const chronomancer = page.locator('.class-choice').filter({ hasText: 'Хрономант Времени' });
  await chronomancer.click();
  await expect(chronomancer).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Вернуться в главное меню' }).click();
  await page.getByRole('button', { name: 'Войти в разлом' }).click();

  const historyMeter = page.locator('.combat-status-panel');
  await page.keyboard.down('w');
  await expect.poll(
    async () => Number(await historyMeter.getAttribute('data-chrono-history')),
    { timeout: 60_000, intervals: [250, 500, 1_000] },
  ).toBeGreaterThanOrEqual(2.9);
  await page.keyboard.up('w');
  await page.keyboard.press('q');
  await expect(page.locator('.toast')).toContainText('Время отмотано на три секунды', { timeout: 5_000 });
  await expectNoPageErrors(page);
});

test('mage and rune forge fits the three required desktop resolutions', async ({ page }) => {
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
  ]) {
    await page.setViewportSize(viewport);
    await page.getByRole('button', { name: 'Маги и руны' }).click();
    const card = page.locator('.arsenal-card');
    await expect(card).toBeVisible();
    const bounds = await card.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height);
    const dimensions = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(dimensions.width).toBeLessThanOrEqual(dimensions.clientWidth);
    await page.getByRole('button', { name: 'Вернуться в главное меню' }).click();
  }
});
