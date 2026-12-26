import axe from 'axe-core';
import { expect, test, type Page } from './fixtures';

async function checkControls(page: Page, selector: string) {
  const result = await page.evaluate(async (target) => {
    await document.fonts.ready;
    const scanner = (window as Window & { axe: typeof axe }).axe;
    const { violations, passes } = await scanner.run(target, {
      runOnly: ['label-content-name-mismatch', 'color-contrast', 'target-size'],
    });
    return {
      passed: passes.map((rule) => rule.id),
      issues: violations.map((rule) => [rule.id, rule.nodes[0].failureSummary]),
    };
  }, selector);
  expect(result.issues).toEqual([]);
  return result.passed;
}

for (const theme of ['dark', 'light']) {
  test(`compact GIF label and walker picker controls in ${theme} mode`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.addInitScript(() => {
      localStorage.setItem('pokedex_walkers_settings_v1', JSON.stringify({ enabled: false }));
    });
    await page.goto('/');
    const toggle = page.getByRole('button', { name: 'GIF: Animated Pokémon sprites' });
    await expect(toggle).toBeVisible();
    if (theme === 'light') await page.keyboard.press('Shift+t');
    await expect(page.locator('html.dark')).toHaveCount(theme === 'dark' ? 1 : 0);
    await page.evaluate(axe.source);
    expect(await checkControls(page, '.sprite-toggle')).toContain('label-content-name-mismatch');
    await toggle.click();
    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    await page.getByRole('button', { name: 'Pokémon Walkers' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: 'Choose' }).check();
    await dialog.getByLabel('Search walker species').fill('mudkip');
    await dialog.getByRole('button', { name: 'mudkip', exact: true }).focus();
    await expect(dialog.getByRole('button', { name: 'Save', exact: true })).toBeInViewport();
    await expect(dialog.getByRole('button', { name: 'Clear input' })).toBeInViewport();
    expect(await checkControls(page, '[role=dialog]')).toEqual(
      expect.arrayContaining(['color-contrast', 'target-size'])
    );
  });
}
