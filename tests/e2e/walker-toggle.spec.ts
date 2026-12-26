import axe from 'axe-core';
import { expect, test } from './fixtures';

test.use({ hasTouch: true, reducedMotion: 'no-preference', viewport: { width: 320, height: 568 } });

test('Enable Walkers keeps a visible state change in forced colors', async ({ page }, testInfo) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Open navigation menu' }).tap();
  await page.getByRole('button', { name: 'Pokémon Walkers' }).tap();
  const toggle = page.getByRole('button', { name: 'Enable Walkers', exact: true });
  const indicator = toggle.locator('[aria-hidden="true"]');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.focus();
  const enabled = await indicator.screenshot({ animations: 'disabled' });
  await toggle.press('Space');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  const disabled = await indicator.screenshot({ animations: 'disabled' });
  await testInfo.attach('enabled', { body: enabled, contentType: 'image/png' });
  await testInfo.attach('disabled', { body: disabled, contentType: 'image/png' });
  expect(enabled.equals(disabled)).toBe(false);
});

for (const theme of ['dark', 'light']) {
  test(`Enable Walkers keeps its visible label in both states in ${theme} mode`, async ({
    page,
  }) => {
    await page.goto('/');
    const menu = page.getByRole('button', { name: 'Open navigation menu' });
    await expect(menu).toBeVisible();
    if (theme === 'light') await page.keyboard.press('Shift+t');
    await expect(page.locator('html.dark')).toHaveCount(theme === 'dark' ? 1 : 0);
    await menu.tap();
    await page.getByRole('button', { name: 'Pokémon Walkers' }).tap();
    const toggle = page.getByRole('button', { name: 'Enable Walkers', exact: true });
    await page.evaluate(axe.source);
    await toggle.evaluate(async (button) => {
      const panel = button.closest('[role="dialog"] > *')!;
      await Promise.all(panel.getAnimations().map((animation) => animation.finished));
    });
    for (const enabled of [true, false]) {
      await expect(toggle).toHaveAttribute('aria-pressed', String(enabled));
      await expect(toggle).toHaveText('Enable Walkers');
      await expect(toggle).toBeInViewport({ ratio: 1 });
      const issues = await toggle.evaluate(async (button) => {
        const scanner = (window as Window & { axe: typeof axe }).axe;
        const { violations, incomplete } = await scanner.run(button, {
          runOnly: ['label-content-name-mismatch', 'color-contrast', 'target-size'],
        });
        return [...violations, ...incomplete].map((rule) => rule.id);
      });
      expect(issues).toEqual([]);
      if (enabled) await toggle.press('Space');
      else await toggle.tap();
    }
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  });
}
