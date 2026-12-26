import { expect, test } from './fixtures';
import { skipWalkthroughOnboarding } from './helpers';

test('the compact GIF control explains which animations it pauses', async ({ page }) => {
  await skipWalkthroughOnboarding(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  const toggle = page.getByRole('button', { name: 'GIF: Animated Pokémon sprites' });
  await expect(toggle.getByText('GIF')).toBeInViewport();
  await expect(toggle).toHaveAccessibleDescription(/card and profile GIFs.*Pokémon Walkers/i);
  await expect(toggle).toHaveAttribute('title', 'Pause card and profile GIFs');
  await toggle.press('Space');
  await expect(toggle).toHaveAttribute('title', 'Play card and profile GIFs');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

for (const mode of ['paused', 'Save-Data', 'reduced motion']) {
  test(`walker roster supports selection without GIF previews: ${mode}`, async ({ page }) => {
    await skipWalkthroughOnboarding(page);
    await page.emulateMedia({
      reducedMotion: mode === 'reduced motion' ? 'reduce' : 'no-preference',
    });
    await page.addInitScript((preference) => {
      localStorage.setItem(
        'pokedex_walkers_settings_v1',
        JSON.stringify({ enabled: false, chosenSpecies: [] })
      );
      localStorage.setItem('pokedex.animatedSprites', String(preference !== 'paused'));
      Object.defineProperty(navigator, 'connection', {
        value: Object.assign(new EventTarget(), {
          saveData: preference === 'Save-Data',
          effectiveType: '4g',
        }),
      });
    }, mode);
    const requests: string[] = [];
    await page.route('**/media/**/*.gif', (route) => {
      requests.push(route.request().url());
      return route.fulfill({
        contentType: 'image/gif',
        body: Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64'),
      });
    });
    await page.goto('/');
    const open = async () => {
      await page.getByRole('button', { name: 'Tools', exact: true }).click();
      await page.getByRole('menuitem', { name: /Pokémon Walkers/ }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('radio', { name: 'Choose' }).check();
      await dialog.getByLabel('Search walker species').fill('mudkip');
      return dialog.getByRole('button', { name: 'mudkip', exact: true });
    };
    const mudkip = await open();
    await expect(mudkip).toHaveAttribute('aria-pressed', 'false');
    await mudkip.click();
    await expect(mudkip).toHaveAttribute('aria-pressed', 'true');
    await expect(mudkip.locator('img')).toHaveCount(0);
    expect(requests).toEqual([]);
    if (mode === 'paused') {
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await page.getByRole('button', { name: 'GIF: Animated Pokémon sprites' }).click();
      const selected = await open();
      await expect(selected).toHaveAttribute('aria-pressed', 'true');
      await selected.scrollIntoViewIfNeeded();
      await expect(selected.locator('img')).toHaveJSProperty('naturalWidth', 1);
      expect(requests.some((url) => url.includes('/mudkip/'))).toBe(true);
      const clear = page.getByRole('button', { name: 'Clear input' });
      const box = (await clear.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(24);
      await clear.press('Enter');
      const input = page.getByLabel('Search walker species');
      await expect(input).toHaveValue('');
      await expect(input).toBeFocused();
    }
  });
}
