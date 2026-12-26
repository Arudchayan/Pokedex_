import { expect, test } from '@playwright/test';

test('a regional form survives reload and exports under its Showdown name', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.locator('#main-search').fill('#0026');
  await page.getByRole('button', { name: /view details for raichu/i }).click();
  const dialog = page.getByRole('dialog');
  const variants = dialog.getByRole('button', { name: /Forms & Variants/i });
  await expect(variants).toBeVisible();
  if ((await variants.getAttribute('aria-expanded')) === 'false') await variants.click();
  await dialog.getByRole('button', { name: /alola/i }).click();
  await expect(dialog.getByRole('heading', { name: /raichu-alola/i })).toBeVisible();
  await dialog.getByRole('button', { name: /add to team/i }).click();
  await page.keyboard.press('Escape');
  const team = page.getByRole('complementary', { name: /team builder/i });
  await expect(team).toContainText(/raichu-alola/i);
  await page.waitForFunction(() => {
    const record = localStorage.getItem('pokedex-storage');
    return record && JSON.parse(record).state.teamCustomizations[26]?.formId === 10100;
  });
  await page.evaluate(() => history.replaceState(null, '', '/'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(team).toContainText(/raichu-alola/i);
  await team.getByRole('button', { name: /export team/i }).click();
  await expect(page.getByLabel('Showdown team to export')).toHaveValue('Raichu-Alola');
});
