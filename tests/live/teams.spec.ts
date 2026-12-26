import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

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

test('repair keeps the imported ability, original record and exact edited export', async ({
  page,
}) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.guide-total')).toContainText('1,025');
  const team = page.getByRole('complementary', { name: /team builder/i });
  const openExport = team.getByRole('button', { name: /export team/i });
  const imported = 'Weezing-Galar\nAbility: Neutralizing Gas';
  await openExport.click();
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await page.getByLabel('Showdown team to import').fill(imported);
  await page.getByRole('button', { name: 'Import Team', exact: true }).click();
  await team.getByRole('button', { name: /edit weezing/i }).click();
  const ability = page.getByLabel('Ability', { exact: true });
  await expect(ability).toHaveValue('neutralizing-gas');
  await expect(ability.locator('option:checked')).toHaveText('Neutralizing Gas');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await page.waitForFunction(() => {
    const raw = localStorage.getItem('pokedex-storage');
    return (
      raw && JSON.parse(raw).state.teamCustomizations[110]?.selectedAbility === 'Neutralizing Gas'
    );
  });
  await page.evaluate(() => history.replaceState(null, '', '/'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(team).toContainText(/weezing-galar/i);
  await openExport.click();
  const field = page.getByLabel('Showdown team to export');
  const edited = await field.inputValue();
  expect(edited.split('\n').slice(0, 2).join('\n')).toBe(imported);
  await page.keyboard.press('Escape');

  // Exercise a damaged record only inside this test's disposable browser profile.
  const original = await page.evaluate(() =>
    navigator.locks.request('pokedex-storage', () => {
      const damaged = localStorage.getItem('pokedex-storage') + '!';
      localStorage.setItem('pokedex-storage', damaged);
      return damaged;
    })
  );
  await page.setViewportSize({ width: 320, height: 710 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('alert')).toContainText('Saving is paused');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /download original/i }).click();
  expect(await readFile(await (await download).path(), 'utf8')).toBe(original);
  await page.getByRole('button', { name: /repair by removing/i }).click();
  await expect(page.locator('.guide-total')).toContainText('1,025');
  const retained = await page.evaluate(() =>
    Object.entries(localStorage).find(([key]) => key.startsWith('pokedex-storage:recovery:'))
  );
  expect(retained?.[1]).toBe(original);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openExport.click();
  await expect(field).toHaveValue(edited);
});
