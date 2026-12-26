import { test, expect, type Locator } from './fixtures';
import { skipWalkthroughOnboarding } from './helpers';

import { species } from './pokeapi';

const pokemon = Array.from({ length: 1025 }, (_, i) =>
  species(i + 1, `pokemon-${i + 1}`, 'overgrow', 'grass', 'poison')
);

const bounds = (entries: Locator) =>
  entries.evaluateAll((nodes) =>
    nodes.slice(0, 5).map((node) => {
      const { x, y, width, height } = node.getBoundingClientRect();
      return { x, y, width, height };
    })
  );

test('a saved list preference starts with compact sprites before any grid artwork', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await skipWalkthroughOnboarding(page);
  await page.route('https://raw.githubusercontent.com/**/sprites/pokemon/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"/>',
    })
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'List View' }).click();
  await expect(page.locator('.dex-row img').first()).toHaveAttribute('src', /pokemon\/1\.png$/);
  const requests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/sprites/pokemon/')) requests.push(request.url());
  });
  await page.reload();
  await expect(page.getByRole('button', { name: 'List View' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(page.locator('.dex-row img').first()).toHaveAttribute('src', /pokemon\/1\.png$/);
  expect(requests.some((url) => url.includes('official-artwork'))).toBe(false);
  await page.getByRole('button', { name: 'Grid View' }).click();
  await expect(page.locator('.dex-card img').first()).toHaveAttribute('src', /\/v1\/1\.webp$/);
});

for (const width of [1440, 390, 768, 1100]) {
  const modes = ['grid', 'list'];
  if (width === 390) modes.push('Save-Data grid', '3g grid', 'reduced-data grid');
  for (const mode of modes) {
    test(`${mode} loading at ${width}px`, async ({ page }) => {
      // This suite verifies the static grid and its existing transfer limits.
      // Animated cards have independent loading and visibility checks.
      if (mode === 'grid') await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 900 });
      await skipWalkthroughOnboarding(page);
      await page.addInitScript((profile) => {
        Object.defineProperty(navigator, 'connection', {
          value: Object.assign(new EventTarget(), {
            saveData: profile === 'Save-Data grid',
            effectiveType: profile === '3g grid' ? '3g' : '4g',
          }),
        });
        if (profile === 'reduced-data grid') {
          const match = window.matchMedia.bind(window);
          window.matchMedia = (query) =>
            match(query === '(prefers-reduced-data: reduce)' ? 'all' : query);
        }
      }, mode);
      let release!: () => void;
      const pending = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route('https://graphql.pokeapi.co/v1beta2', async (route) => {
        await pending;
        await route.fulfill({ json: { data: { pokemon } } });
      });
      const images: string[] = [];
      await page.route('**/sprites/pokemon/**', async (route) => {
        images.push(route.request().url());
        await route.fulfill({
          contentType: 'image/svg+xml',
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"/>',
        });
      });
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      if (mode === 'list') await page.getByRole('button', { name: 'List View' }).click();
      const results = page.getByRole('region', { name: 'Pokemon results' });
      await expect(results).toHaveAttribute('aria-busy', 'true');
      const sheets = results.locator('.dex-sheet');
      await expect(sheets.first()).toBeVisible();
      const checkResize = async () => {
        // Crossing 640px changes the gap even though both widths have two columns.
        for (const [nextWidth, gap] of [
          [390, 8],
          [768, 16],
        ]) {
          await page.setViewportSize({ width: nextWidth, height: 900 });
          await expect
            .poll(async () => {
              const [first, second] = await bounds(sheets);
              return second.x - first.x - first.width;
            })
            .toBe(gap);
        }
      };
      if (width === 768 && mode === 'grid') await checkResize();
      const before = await bounds(sheets);
      release();
      await expect(results).toHaveAttribute('aria-busy', 'false');
      await expect(results.locator('.dex-art img').first()).toHaveJSProperty('naturalWidth', 96);
      const after = await bounds(sheets);
      expect(after).toHaveLength(5);
      after.forEach(({ y, ...box }, index) => {
        const { y: top, ...placeholder } = before[index];
        expect(box).toEqual(placeholder);
        // The virtualizer rounds measured heights to whole pixels.
        expect(Math.abs(y - top)).toBeLessThanOrEqual(1);
      });
      expect(images.length).toBeGreaterThan(0);
      expect(images.length).toBeLessThanOrEqual(mode === 'list' ? 10 : 16);
      for (const url of images) {
        expect(url.includes('/official-artwork/')).toBe(mode === 'grid');
        expect(url).not.toContain('/shiny/');
      }
      const distant = results.locator('[data-poke-id="12"] .dex-art img');
      const target =
        mode === 'list' ? distant : results.locator('[data-poke-id="16"] .dex-art img');
      await expect(target).not.toHaveAttribute('src', /.+/);
      await target.scrollIntoViewIfNeeded();
      await expect(target).toHaveJSProperty('naturalWidth', 96);
      if (width === 768 && mode === 'grid') {
        await page.evaluate(() => {
          window.addEventListener('error', (event) => {
            if (event.message.includes('ResizeObserver')) {
              document.documentElement.dataset.resizeError = event.message;
            }
          });
        });
        for (let i = 0; i < 3; i++) {
          await checkResize();
          await page.evaluate(
            () =>
              new Promise<void>((done) =>
                requestAnimationFrame(() => requestAnimationFrame(() => done()))
              )
          );
          const slots = await bounds(sheets);
          expect(slots[2].y).toBeGreaterThanOrEqual(slots[0].y + slots[0].height);
        }
        expect(await page.locator('html').getAttribute('data-resize-error')).toBeNull();
      }
      if (width === 1440) {
        const last = results.locator('[data-poke-id="1025"]');
        expect(images.some((url) => url.endsWith('/1025.png'))).toBe(false);
        expect(images.some((url) => url.endsWith('/60.png'))).toBe(false);
        await results.getByRole('grid').press('End');
        await expect(last.locator('[data-entry-details]')).toBeFocused();
        await expect(last.locator('img')).toHaveJSProperty('naturalWidth', 96);
      }
    });
  }
}
