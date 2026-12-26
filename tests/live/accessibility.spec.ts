import { expect, test, type Page } from '@playwright/test';
import axe from 'axe-core';

// Inject the scanner from the test runner. The production app ships no axe code.
async function scan(page: Page, state: string) {
  await test.step(`Check ${state}`, async () => {
    const results = await page.evaluate(async () => {
      await document.fonts.ready;
      const engine = (window as Window & { axe?: typeof axe }).axe;
      if (!engine) throw new Error('The accessibility scanner was not loaded.');
      const { violations, incomplete, passes } = await engine.run({
        runOnly: {
          type: 'tag',
          values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
        },
      });
      return {
        violations,
        review: incomplete.map(({ id, nodes }) => ({ id, targets: nodes.map((n) => n.target) })),
        passedRules: passes.length,
      };
    });
    await test.info().attach(state, {
      contentType: 'application/json',
      body: JSON.stringify(results, null, 2),
    });
    expect(results.passedRules).toBeGreaterThan(0);
    expect.soft(results.violations, state).toEqual([]);
  });
}

for (const theme of ['dark', 'light']) {
  test(`catalog and team accessibility in ${theme} mode`, async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const card = page.getByRole('gridcell').first();
    await expect(card).toContainText(/bulbasaur/i);
    if (theme === 'light') await page.keyboard.press('Shift+t');
    await expect(page.locator('html.dark')).toHaveCount(theme === 'dark' ? 1 : 0);
    await page.evaluate(axe.source);
    await scan(page, 'desktop catalog');

    const team = page.getByRole('complementary', { name: /team builder/i });
    await card.getByRole('button', { name: /add to team/i }).click();
    await team.getByRole('button', { name: /export team/i }).click();
    await expect(page.getByLabel('Showdown team to export')).toHaveValue(/bulbasaur/i);
    await scan(page, 'export');
    await page.getByRole('button', { name: 'Import', exact: true }).click();
    const field = page.getByLabel('Showdown team to import');
    await expect(field).toBeEditable();
    await scan(page, 'import');
    await field.fill('Missing species');
    await page.getByRole('button', { name: 'Import Team', exact: true }).click();
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await scan(page, 'import error');
    await page.keyboard.press('Escape');
    await expect(field).toBeHidden();

    await team.getByRole('button', { name: /edit bulbasaur/i }).click();
    await expect(page.getByLabel('Held Item', { exact: true })).toBeVisible();
    await scan(page, 'move editor');
    await page.getByRole('tab', { name: /Stats & EVs/ }).click();
    await expect(page.getByLabel('Level', { exact: true })).toBeVisible();
    await scan(page, 'stats editor');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.setViewportSize({ width: 390, height: 844 });
    const shortcut = page.getByRole('banner').getByRole('button', { name: /Team: 1\/6/ });
    await expect(shortcut).toBeVisible();
    await scan(page, 'mobile catalog');
    await card.getByRole('button', { name: /view details for bulbasaur/i }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: /bulbasaur/i }).first()).toBeVisible();
    await scan(page, 'mobile detail');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await shortcut.click();
    const expand = dialog.getByRole('button', { name: /open full team builder/i });
    await expect(expand).toBeVisible();
    await scan(page, 'team sheet');
    await expand.click();
    await expect(team).toBeVisible();
    await scan(page, 'full team builder');
  });
}
