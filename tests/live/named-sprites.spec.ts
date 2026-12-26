import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'block', reducedMotion: 'no-preference' });

test('Pecharunt loads regular and shiny GIFs from the named source and retains a still fallback', async ({
  page,
}) => {
  const base = 'https://play.pokemonshowdown.com/sprites/';
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', {
      value: Object.assign(new EventTarget(), { effectiveType: '4g', saveData: false }),
    });
  });
  await page.goto('/?search=pecharunt', { waitUntil: 'domcontentloaded' });
  const card = page.locator('[data-poke-id="1025"]');
  const tile = card.locator('.dex-art img');
  await expect(tile).toHaveAttribute('src', `${base}ani/pecharunt.gif`);
  await tile.evaluate((img: HTMLImageElement) => img.decode());
  await card.getByRole('button', { name: /view details/i }).press('Enter');
  const dialog = page.getByRole('dialog');
  const profile = dialog.locator('.species-plate img');
  await expect(profile).toHaveAttribute('src', `${base}ani/pecharunt.gif`);
  await dialog.getByLabel('Toggle shiny').click();
  await expect(profile).toHaveAttribute('src', `${base}ani-shiny/pecharunt.gif`);
  await profile.evaluate((img: HTMLImageElement) => img.decode());
  await page.keyboard.press('Escape');

  // Simulate only the named host going offline; the catalog can still use its thumbnail.
  let misses = 0;
  await page.route(`${base}**`, (route) => {
    misses++;
    return route.abort();
  });
  await page.reload();
  await expect.poll(() => misses).toBe(1);
  await expect(tile).toHaveAttribute('src', '/sprites/pokemon/official-artwork/v1/1025.webp');
  await tile.evaluate((img: HTMLImageElement) => img.decode());
  expect(misses).toBe(1);
});
