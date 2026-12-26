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
  await modal.getByText(/Drag a walker or tap it/).click();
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

async function visitWithLegacySettings(page: Page, height?: number) {
  await page.addInitScript(
    ({ storageKey, height }) => {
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
            playgroundHeightPx: height,
            interactive: false,
          })
        );
      }
    },
    { storageKey: key, height }
  );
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

async function enableInteractive(page: Page, catalog = false, height?: number, size?: number) {
  await visitWithLegacySettings(page, height);
  const dialog = await openSettings(page);
  if (catalog) await dialog.getByLabel('Placement').selectOption('catalog');
  if (size) await dialog.getByLabel('Sprite size (px)').fill(String(size));
  await dialog.getByRole('checkbox', { name: 'Interactive' }).check();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  return page.getByRole('button', { name: 'Move mudkip' });
}

test('keyboard movement stays bounded, Escape restores and Enter resumes', async ({ page }) => {
  const button = await enableInteractive(page);
  await expect(button).toHaveAccessibleDescription(/arrow keys.*Escape/);
  await button.focus();
  await page.keyboard.press('Space');
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  const start = (await button.boundingBox())!;
  const direction = start.x > 100 ? -1 : 1;
  await page.keyboard.press(direction < 0 ? 'ArrowLeft' : 'ArrowRight');
  await expect.poll(async () => (await button.boundingBox())!.x).toBe(start.x + direction * 16);
  await page.keyboard.press('Escape');
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  expect(Math.abs((await button.boundingBox())!.x - start.x)).toBeLessThan(8);
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowUp');
  const area = button.locator('..');
  await expect
    .poll(async () => (await button.boundingBox())!.y)
    .toBe((await area.boundingBox())!.y);
  await page.keyboard.press('Enter');
  await expect(button.locator('img')).toHaveAttribute('src', /default_walk_8fps\.gif$/);
  await expect(area).toHaveCSS('pointer-events', 'none');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await expect(area).toHaveCSS('pointer-events', 'none');
});

test.describe('touch placement', () => {
  test.use({ hasTouch: true });
  test('a maximum-height strip leaves room for notifications in landscape and on resize', async ({
    page,
  }) => {
    const button = await enableInteractive(page, false, 260);
    const strip = button.locator('..');
    const saved = page.getByText('Pokemon Walkers settings saved.', { exact: true });
    const stack = page.locator('.guide-notifications').filter({ has: saved });
    await expect(saved).toBeVisible();
    await stack.getByRole('button', { name: 'Dismiss notification' }).focus();
    for (const [width, height, expected] of [
      [800, 360, 260],
      [800, 300, 236],
      [390, 844, 100],
      [800, 360, 260],
    ]) {
      await page.setViewportSize({ width, height });
      await expect(strip).toHaveCSS('height', `${expected}px`);
      await expect(stack).toHaveCSS('bottom', `${expected + 8}px`);
      const rect = (await stack.boundingBox())!;
      expect(rect.y).toBeGreaterThanOrEqual(0);
      expect(rect.y + rect.height).toBeLessThanOrEqual((await strip.boundingBox())!.y);
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(strip).toHaveCount(0);
    await expect(stack).toHaveCSS('bottom', '16px');
    await stack.getByRole('button', { name: 'Dismiss notification' }).click();
    await expect(saved).toHaveCount(0);
  });
  test('top-row taps reach a small walker on a short landscape screen', async ({ page }) => {
    const button = await enableInteractive(page, false, 260, 24);
    const strip = button.locator('..');
    const saved = page.getByText('Pokemon Walkers settings saved.', { exact: true });
    await page.getByRole('button', { name: 'Dismiss notification' }).focus();
    await page.setViewportSize({ width: 800, height: 300 });
    await expect(button).toHaveCSS('height', '24px');
    await button.press('Space');
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    const x = (await button.boundingBox())!.x > 400 ? 300 : 500;
    const y = (await strip.boundingBox())!.y + 12;
    await expect(saved).toBeVisible();
    await page.touchscreen.tap(x, y);
    await expect(button).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(async () => (await button.boundingBox())!.y).toBe(y - 12);
    await expect(saved).toBeVisible();
    await page.touchscreen.tap(x, y);
    await expect(button).toHaveAttribute('aria-pressed', 'true');
  });
  test('oversized walkers fit above the screen edge and regain their saved size', async ({
    page,
  }) => {
    const button = await enableInteractive(page, false, 260, 256);
    const stack = page.locator('.guide-notifications');
    await stack.getByRole('button', { name: 'Dismiss notification' }).focus();
    for (const [width, height, size] of [
      [800, 300, 236],
      [568, 240, 176],
      [800, 360, 256],
    ]) {
      await page.setViewportSize({ width, height });
      await expect(button).toHaveCSS('width', `${size}px`);
      await expect(button.locator('img')).toHaveCSS('height', `${size}px`);
      await expect
        .poll(async () => {
          const toast = (await stack.boundingBox())!;
          const walker = (await button.boundingBox())!;
          return (
            toast.y >= 0 &&
            toast.y + toast.height + 8 <= walker.y &&
            walker.y + walker.height <= height
          );
        })
        .toBe(true);
    }
    await stack.getByRole('button', { name: 'Dismiss notification' }).tap();
    await expect(stack).toHaveCount(0);
  });
  test('tap to select, cancel and place without dragging', async ({ page }) => {
    const button = await enableInteractive(page);
    const area = button.locator('..');
    await expect(button).toBeVisible();
    const saved = page.getByText('Pokemon Walkers settings saved.', { exact: true });
    await expect(saved).toBeVisible();
    const toast = saved.locator('xpath=ancestor::*[@data-toast-id]');
    const notification = (await toast.boundingBox())!;
    expect(notification.y + notification.height).toBeLessThanOrEqual((await area.boundingBox())!.y);
    const tapWalker = async () => {
      const point = await button.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const x = r.x + r.width / 2;
        const y = r.y + r.height / 2;
        return { x, y, hit: el.contains(document.elementFromPoint(x, y)) };
      });
      expect(point.hit).toBe(true);
      await page.touchscreen.tap(point.x, point.y);
    };
    await tapWalker();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await tapWalker();
    await expect(area).toHaveCSS('pointer-events', 'none');
    await tapWalker();
    await expect(area.getByText(/Tap to place/)).toBeVisible();
    const box = (await area.boundingBox())!;
    const left = (await button.boundingBox())!.x > box.width / 2;
    await page.touchscreen.tap(box.x + (left ? 2 : box.width - 2), box.y + 2);
    await expect(area).toHaveCSS('pointer-events', 'none');
    const placed = (await button.boundingBox())!;
    expect(placed.y).toBe(box.y);
    expect(Math.abs(placed.x - (left ? box.x : box.x + box.width - 96))).toBeLessThan(8);
    await expect(button.locator('img')).toHaveAttribute('src', /default_walk_8fps\.gif$/);
  });
});

test('a separate strip keeps draggable GIFs clear of the catalog across reload and resize', async ({
  page,
}) => {
  const button = await enableInteractive(page, true);
  const sprite = page.getByRole('img', { name: 'mudkip', exact: true });
  await expect(sprite).toHaveCSS('pointer-events', 'auto');
  await expect(button.locator('..')).toHaveCSS('position', 'relative');
  await page.reload();
  await expect(sprite).toBeVisible();
  const box = (await sprite.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(sprite).toHaveAttribute('src', /default_idle_8fps\.gif$/);
  await page.mouse.move(220, box.y + box.height / 2);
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
