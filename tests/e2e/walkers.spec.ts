import { expect, test, type Page } from './fixtures';
import { skipWalkthroughOnboarding } from './helpers';

const key = 'pokedex_walkers_settings_v1';

test.beforeEach(async ({ page, context }) => {
  await skipWalkthroughOnboarding(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await context.route('https://raw.githubusercontent.com/**/media/**/*.gif', (route) =>
    route.fulfill({
      contentType: 'image/gif',
      body: Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64'),
    })
  );
});

const walkers = 'img[src*="/media/"][src$="_8fps.gif"]';

test('default walkers remain separate along the bottom after resizing', async ({ page }) => {
  await page.goto('/');
  const sprites = page.locator(walkers);
  await expect(sprites).toHaveCount(3);
  for (const width of [1440, 320, 390, 1024]) {
    await page.setViewportSize({ width, height: 700 });
    await expect
      .poll(() =>
        sprites.evaluateAll((imgs) => {
          const rects = imgs.map((img) => img.getBoundingClientRect());
          return (
            rects.length === 3 &&
            rects.every(
              (r, i) =>
                r.left >= 0 &&
                r.right <= innerWidth &&
                r.bottom === innerHeight &&
                (i === 0 || r.left > rects[i - 1].right)
            )
          );
        })
      )
      .toBe(true);
  }
});

test('the dragging option has a large checkbox and a clickable explanation', async ({ page }) => {
  await page.goto('/');
  const modal = await openSettings(page);
  const interactive = modal.getByRole('checkbox', { name: /interactive/i });
  await modal.getByText('Allow dragging the walkers.').click();
  await expect(interactive).toBeChecked();
  expect((await interactive.boundingBox())!.width).toBeGreaterThanOrEqual(24);
});

async function openSettings(page: Page) {
  await page.getByRole('button', { name: 'Tools', exact: true }).click();
  await page.getByRole('menuitem', { name: /Pokémon Walkers/ }).click();
  return page.getByRole('dialog');
}

for (const blocked of [false, true]) {
  test(`first visit with ${blocked ? 'blocked' : 'available'} walker storage`, async ({ page }) => {
    if (blocked) {
      await page.addInitScript((storageKey) => {
        const { getItem, setItem } = Storage.prototype;
        Storage.prototype.getItem = function (k) {
          if (k === storageKey) throw new DOMException('Blocked', 'SecurityError');
          return getItem.call(this, k);
        };
        Storage.prototype.setItem = function (k, value) {
          if (k === storageKey) throw new DOMException('Blocked', 'SecurityError');
          setItem.call(this, k, value);
        };
      }, key);
    }
    await page.goto('/');
    const sprites = page.locator(walkers);
    await expect(sprites).toHaveCount(3);
    expect(
      new Set(await sprites.evaluateAll((imgs) => imgs.map((img) => img.getAttribute('alt')))).size
    ).toBe(3);
    for (const sprite of await sprites.all()) {
      await expect(sprite).toBeVisible();
      await expect(sprite).toHaveCSS('width', '48px');
      await expect(sprite).toHaveCSS('pointer-events', 'none');
      await expect(sprite.locator('..')).toHaveCSS('bottom', '0px');
    }
    const dialog = await openSettings(page);
    await expect(dialog.getByRole('checkbox', { name: 'Interactive' })).not.toBeChecked();
    await expect(dialog.getByRole('radio', { name: 'Random' })).toBeChecked();
    const toggle = dialog.getByRole('button', { name: 'Enable Walkers' });
    const save = dialog.getByRole('button', { name: 'Save', exact: true });
    await toggle.click();
    await save.click();
    await expect(sprites).toHaveCount(0);
    if (!blocked) await page.reload();
    await openSettings(page);
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(sprites).toHaveCount(0);
    await toggle.click();
    await save.click();
    await expect(sprites).toHaveCount(3);
  });
}

for (const preference of ['Save-Data', 'reduced data', 'reduced motion']) {
  test(`${preference} prevents first-visit walker requests`, async ({ page }) => {
    if (preference === 'reduced motion') await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript((mode) => {
      if (mode === 'Save-Data') {
        Object.defineProperty(navigator, 'connection', { value: { saveData: true } });
      } else if (mode === 'reduced data') {
        const match = window.matchMedia.bind(window);
        window.matchMedia = (query) =>
          match(query === '(prefers-reduced-data: reduce)' ? 'all' : query);
      }
    }, preference);
    const requests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/media/') && request.url().endsWith('.gif'))
        requests.push(request.url());
    });
    await page.goto('/');
    const dialog = await openSettings(page);
    await expect(dialog.getByText(/Walkers are paused/)).toBeVisible();
    await expect(page.locator(walkers)).toHaveCount(0);
    expect(requests).toEqual([]);
  });
}

async function visitWithLegacySettings(page: Page) {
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
}

test('legacy GIFs stay at the bottom, let taps through and follow reduced motion', async ({
  page,
}) => {
  await visitWithLegacySettings(page);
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
  await visitWithLegacySettings(page);
  const dialog = await openSettings(page);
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
  await visitWithLegacySettings(page);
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
