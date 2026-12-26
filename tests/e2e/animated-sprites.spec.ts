import { expect, test, type Page } from './fixtures';
import { skipWalkthroughOnboarding } from './helpers';
import { species } from './pokeapi';

const gif = /\/other\/showdown\/(?:shiny\/)?\d+\.gif$/;
const pixel = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64');
const toggle = { name: 'GIF: Animated Pokémon sprites', exact: true };

test.beforeEach(async ({ page }) => {
  await skipWalkthroughOnboarding(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.route('https://raw.githubusercontent.com/**/sprites/pokemon/**', (route) =>
    route.fulfill({ contentType: 'image/gif', body: pixel })
  );
});

test('tiles and the species header share shiny GIFs and an accessible pause preference', async ({
  page,
}) => {
  await page.goto('/');
  const cell = page.locator('[data-poke-id="1"]');
  const image = cell.locator('.dex-art img');
  await expect(image).toHaveAttribute('src', /showdown\/1\.gif$/);
  await cell.getByRole('button', { name: /view details/i }).press('Enter');
  const dialog = page.getByRole('dialog');
  const hero = dialog.locator('.species-plate img');
  await expect(hero).toHaveAttribute('src', /showdown\/1\.gif$/);
  await dialog.getByLabel('Toggle shiny').click();
  await expect(hero).toHaveAttribute('src', /showdown\/shiny\/1\.gif$/);
  await dialog.getByRole('button', toggle).press('Space');
  await expect(hero).toHaveAttribute('src', /official-artwork\/shiny\/1\.png$/);
  await page.keyboard.press('Escape');
  await expect(image).toHaveAttribute('src', /\/v1\/1\.webp$/);
  await page.reload();
  const button = page.getByRole('button', toggle);
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await expect(image).toHaveAttribute('src', /\/v1\/1\.webp$/);
  await button.click();
  await expect(image).toHaveAttribute('src', /showdown\/1\.gif$/);
  await page.keyboard.press('Shift+s');
  await expect(image).toHaveAttribute('src', /showdown\/shiny\/1\.gif$/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(image).toHaveAttribute('src', /\/v1\/shiny\/1\.webp$/);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(image).toHaveAttribute('src', /showdown\/shiny\/1\.gif$/);
});

test('a missing GIF falls back once on each surface without changing the selected species', async ({
  page,
}) => {
  let misses = 0;
  await page.route('**/other/showdown/1.gif', (route) => {
    misses++;
    return route.abort();
  });
  await page.goto('/');
  const cell = page.locator('[data-poke-id="1"]');
  await expect.poll(() => misses).toBe(1);
  await expect(cell.locator('.dex-art img')).toHaveAttribute('src', /\/v1\/1\.webp$/);
  await cell.getByRole('button', { name: /view details/i }).press('Enter');
  const hero = page.locator('.species-plate img');
  await expect(hero).toHaveAttribute('src', /official-artwork\/1\.png$/);
  await expect(hero).toHaveJSProperty('naturalWidth', 1);
  expect(misses).toBe(2);
});

test('the animation request follows the selected form, including shiny regional variants', async ({
  page,
}) => {
  await page.route('**/v1beta2', (route) => {
    const { query } = route.request().postDataJSON();
    if (!query.includes('getPokemonDetails')) return route.fallback();
    const raichu = species(26, 'raichu', 'static', 'electric');
    const alola = species(10100, 'raichu-alola', 'surge-surfer', 'electric', 'psychic');
    return route.fulfill({
      json: {
        data: {
          pokemonspecies: [
            {
              id: 26,
              name: 'raichu',
              ...raichu.pokemonspecy,
              pokemonspeciesnames: [],
              pokemons: [raichu, alola].map((p, i) => ({
                ...p,
                height: 8,
                weight: 300,
                is_default: i === 0,
                pokemonsprites: [],
              })),
            },
          ],
        },
      },
    });
  });
  await page.goto('/?pokemon=26');
  const dialog = page.getByRole('dialog');
  const hero = dialog.locator('.species-plate img');
  await expect(hero).toHaveAttribute('src', /showdown\/26\.gif$/);
  await dialog.getByRole('button', { name: 'Forms & Variants' }).click();
  await dialog.getByRole('button', { name: /alola/i }).first().click();
  await expect(hero).toHaveAttribute('src', /showdown\/10100\.gif$/);
  await dialog.getByLabel('Toggle shiny').click();
  await expect(hero).toHaveAttribute('src', /showdown\/shiny\/10100\.gif$/);
});

async function mockLongCatalog(page: Page) {
  await page.route('**/v1beta2', (route) =>
    route.fulfill({
      json: {
        data: {
          pokemon: Array.from({ length: 1025 }, (_, i) =>
            species(i + 1, `species-${i + 1}`, 'static', 'electric')
          ),
        },
      },
    })
  );
}

test('resuming motion after scrolling skips previously visible cards', async ({ page }) => {
  await mockLongCatalog(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const playing = page.locator('.dex-art img[src$=".gif"]');
  await expect(playing).toHaveCount(8);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(playing).toHaveCount(0);
  await page.evaluate(() => scrollTo({ top: 1000, behavior: 'instant' }));
  // The original rows are still mounted in the virtualizer's overscan.
  const previous = page.locator('[data-poke-id="8"]');
  await expect(previous).toBeAttached();
  await expect(previous).not.toBeInViewport();
  const current = page.locator('[data-poke-id="13"] .dex-art img');
  await expect(current).toBeInViewport();
  await expect(current).toHaveJSProperty('complete', true);
  const resumed: string[] = [];
  page.on('request', (req) => {
    if (gif.test(req.url())) resumed.push(req.url());
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(current).toHaveAttribute('src', /showdown\/13\.gif$/);
  await current.evaluate((img: HTMLImageElement) => img.decode());
  expect(resumed.some((url) => url.endsWith('/13.gif'))).toBe(true);
  expect(resumed.filter((url) => /\/[1-8]\.gif$/.test(url))).toEqual([]);
});

test('320px through desktop keep a one-line brand and only animate visible artwork', async ({
  page,
}) => {
  const urls: string[] = [];
  page.on('request', (req) => {
    if (gif.test(req.url())) urls.push(req.url());
  });
  await mockLongCatalog(page);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await expect(page.locator('[data-poke-id="1"] .dex-art img')).toHaveAttribute('src', gif);
  const firstPage = page.locator('.dex-art img[src$=".gif"]');
  await expect(firstPage).toHaveCount(2);
  await firstPage.evaluateAll((imgs) =>
    Promise.all(imgs.map((img) => (img as HTMLImageElement).decode()))
  );
  expect(urls.length).toBe(2);
  const distant = page.locator('[data-poke-id="8"] .dex-art img');
  await distant.scrollIntoViewIfNeeded();
  await expect(distant).toHaveAttribute('src', /showdown\/8\.gif$/);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  for (const width of [320, 360, 390, 768, 880, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const header = page.locator('.guide-header');
    await expect(header.getByRole('button', toggle)).toBeInViewport();
    await expect
      .poll(() =>
        header.evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth &&
            el.clientHeight <= parseInt(getComputedStyle(el).getPropertyValue('--guide-header'))
        )
      )
      .toBe(true);
  }
  expect(urls.some((url) => url.endsWith('/60.gif'))).toBe(false);
  expect(urls.some((url) => url.endsWith('/1025.gif'))).toBe(false);
});

test('Save-Data prevents animation requests on both surfaces and follows connection changes', async ({
  page,
}) => {
  const urls: string[] = [];
  page.on('request', (req) => {
    if (gif.test(req.url())) urls.push(req.url());
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', {
      value: Object.assign(new EventTarget(), { saveData: true, effectiveType: '4g' }),
    });
  });
  await page.goto('/');
  const cell = page.locator('[data-poke-id="1"]');
  await expect(cell.locator('.dex-art img')).toHaveAttribute('src', /pokemon\/1\.png$/);
  await cell.getByRole('button', { name: /view details/i }).press('Enter');
  const hero = page.locator('.species-plate img');
  await expect(hero).toHaveAttribute('src', /official-artwork\/1\.png$/);
  await expect(page.locator('.sprite-toggle')).toHaveCount(0);
  expect(urls).toEqual([]);
  await page.evaluate(() => {
    const connection = (
      navigator as Navigator & { connection: EventTarget & { saveData: boolean } }
    ).connection;
    connection.saveData = false;
    connection.dispatchEvent(new Event('change'));
  });
  await expect(hero).toHaveAttribute('src', /showdown\/1\.gif$/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(hero).toHaveAttribute('src', /official-artwork\/1\.png$/);
});

test('sprite playback can be paused when site preferences cannot be stored', async ({ page }) => {
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'pokedex.animatedSprites') throw new DOMException('Blocked', 'SecurityError');
      set.call(this, key, value);
    };
  });
  await page.goto('/');
  const image = page.locator('[data-poke-id="1"] .dex-art img');
  await expect(image).toHaveAttribute('src', gif);
  await page.getByRole('button', toggle).click();
  await expect(image).toHaveAttribute('src', /\/v1\/1\.webp$/);
  await page.locator('[data-poke-id="1"] [data-entry-details]').press('Enter');
  await expect(page.locator('.species-plate img')).toHaveAttribute(
    'src',
    /official-artwork\/1\.png$/
  );
});
