import { expect, test } from './fixtures';
import { skipWalkthroughOnboarding } from './helpers';

const key = 'pokedex_walkers_settings_v1';

test.beforeEach(async ({ page }) => {
  await skipWalkthroughOnboarding(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.route('https://raw.githubusercontent.com/**/media/**/*.gif', (route) =>
    route.fulfill({
      contentType: 'image/gif',
      body: Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64'),
    })
  );
  await page.addInitScript((storageKey) => {
    if (!localStorage.getItem(storageKey)) {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          enabled: true,
          rosterMode: 'choose',
          chosenSpecies: ['mudkip'],
          count: 1,
          speedPxPerSec: 10,
          spriteSizePx: 96,
          interactive: false,
        })
      );
    }
  }, key);
  await page.goto('/');
});

test('legacy GIFs stay at the bottom, let taps through and follow reduced motion', async ({
  page,
}) => {
  const sprite = page.getByRole('img', { name: 'mudkip', exact: true });
  await expect(sprite).toBeVisible();
  await expect(sprite).toHaveAttribute('src', /\/mudkip\/default_walk_8fps\.gif$/);
  await expect(sprite).toHaveCSS('width', '96px');
  await expect(sprite.locator('..')).toHaveCSS('position', 'fixed');
  await expect(sprite).toHaveCSS('pointer-events', 'none');
  await expect(sprite).toHaveCSS('touch-action', 'auto');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(sprite).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(sprite).toBeVisible();
});

test('a separate strip keeps draggable GIFs clear of the catalog across reload and resize', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Tools', exact: true }).click();
  await page.getByRole('menuitem', { name: /Pokémon Walkers/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Placement').selectOption('catalog');
  await dialog.getByRole('checkbox', { name: 'Interactive' }).check();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  const sprite = page.getByRole('img', { name: 'mudkip', exact: true });
  await expect(sprite).toHaveCSS('pointer-events', 'auto');
  await expect(sprite.locator('..')).toHaveCSS('position', 'relative');
  await page.reload();
  await expect(sprite).toBeVisible();
  const box = (await sprite.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(sprite).toHaveAttribute('src', /default_idle_8fps\.gif$/);
  await page.mouse.move(60, box.y + box.height / 2);
  await expect.poll(async () => (await sprite.boundingBox())?.x).toBeLessThan(25);
  await page.mouse.up();
  await expect(sprite).toHaveAttribute('src', /default_walk_8fps\.gif$/);
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 320, height: 568 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(page.locator('main')).toBeVisible();
    await expect
      .poll(() =>
        sprite.evaluate((img) => {
          const rect = img.getBoundingClientRect();
          return (
            rect.left >= 0 &&
            rect.right <= innerWidth &&
            rect.bottom <= document.querySelector('main')!.getBoundingClientRect().top
          );
        })
      )
      .toBe(true);
  }
  await page.locator('[data-poke-id="1"]').getByRole('button', { name: 'Add to team' }).click();
  await expect(page.getByRole('button', { name: /Team: 1\/6/ })).toBeVisible();
});

test('turning walkers off in another tab removes them without clearing the roster', async ({
  page,
  context,
}) => {
  const sprite = page.getByRole('img', { name: 'mudkip', exact: true });
  await expect(sprite).toBeVisible();
  const tab = await context.newPage();
  await tab.goto('/');
  await tab.evaluate((storageKey) => {
    const settings = JSON.parse(localStorage.getItem(storageKey)!);
    localStorage.setItem(storageKey, JSON.stringify({ ...settings, enabled: false }));
  }, key);
  await expect(sprite).toHaveCount(0);
  await page.reload();
  await expect(page.locator('[data-poke-id="1"]')).toBeVisible();
  await expect(sprite).toHaveCount(0);
  expect(
    await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).chosenSpecies, key)
  ).toEqual(['mudkip']);
});
