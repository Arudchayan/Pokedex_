import { expect, test } from '@playwright/test';

test('the production worker separates artwork and reuses current and legacy images offline', async ({
  page,
  context,
}) => {
  const base = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/';
  const art = `${base}other/official-artwork/`;
  const thumb = '/sprites/pokemon/official-artwork/v1/';
  const session = await context.newCDPSession(page);
  await session.send('Network.enable');

  // Seed real opaque entries before installing the worker, as on an older compact grid.
  await page.goto('/favicon.ico');
  await page.evaluate(
    async (urls) => {
      const cache = await caches.open('pokeapi-sprites');
      for (const url of urls) {
        const response = await fetch(url, { mode: 'no-cors' });
        if (response.type !== 'opaque') throw new Error('Expected a legacy opaque response');
        await cache.put(url, response);
      }
    },
    [`${base}2.png`, `${art}3.png`]
  );
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', {
      value: Object.assign(new EventTarget(), {
        effectiveType: '4g',
        saveData: sessionStorage.saveData === 'true',
      }),
    });
  });
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  const precached = await page.evaluate(async (path) => {
    const names = (await caches.keys()).filter((name) => name.includes('precache'));
    const keys = await Promise.all(names.map(async (name) => (await caches.open(name)).keys()));
    return keys
      .flat()
      .map((request) => new URL(request.url).pathname)
      .filter(
        (url) => url.startsWith(path) || url.startsWith('/catalog/') || url === '/index.html'
      );
  }, thumb);
  expect(precached).toEqual(['/index.html']);
  const images = page.locator('.dex-art img');
  const decoded = async (index: number, url: string) => {
    const image = images.nth(index);
    await expect(image).toHaveAttribute('src', url);
    await image.evaluate((node: HTMLImageElement) => node.decode());
  };
  const cached = (cacheName: string, url: string) =>
    page.evaluate(
      async ({ cacheName, url }) => {
        const response = await caches.match(url, { cacheName });
        return response && [response.type, response.status];
      },
      { cacheName, url }
    );

  await page.reload();
  await decoded(0, `${thumb}1.webp`);
  await expect.poll(() => cached('catalog-thumbnails', `${thumb}1.webp`)).toEqual(['basic', 200]);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const animation = `${base}other/showdown/1.gif`;
  await decoded(0, animation);
  await expect.poll(() => cached('species-gifs', animation)).toEqual(['cors', 200]);
  expect(await cached('pokeapi-sprites', animation)).toBeUndefined();
  // No compact sprite or full illustration has been requested for Bulbasaur.
  expect(await cached('pokeapi-sprites', `${base}1.png`)).toBeUndefined();
  expect(await cached('pokeapi-artwork', `${art}1.png`)).toBeUndefined();
  await session.send('Network.clearBrowserCache');
  await context.setOffline(true);
  await page.reload();
  await decoded(0, animation);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await decoded(0, `${thumb}1.webp`);
  await page.getByRole('button', { name: 'List View' }).click();
  await decoded(0, `${base}1.png`);
  await expect(images.first()).toHaveJSProperty('naturalWidth', 256);
  await page.getByRole('button', { name: 'Grid View' }).click();
  await page.evaluate(() => sessionStorage.setItem('saveData', 'true'));
  await page.reload();
  await decoded(0, `${base}1.png`);
  await expect(images.first()).toHaveJSProperty('naturalWidth', 256);
  expect(await cached('pokeapi-sprites', `${base}1.png`)).toBeUndefined();
  await context.setOffline(false);
  await page.evaluate(async (url) => {
    await (await fetch(url)).blob();
  }, `${art}1.png`);
  await expect.poll(() => cached('pokeapi-artwork', `${art}1.png`)).toEqual(['cors', 200]);
  expect(await cached('pokeapi-sprites', `${art}1.png`)).toBeUndefined();

  // Reconnecting should fill the compact cache with the real sprite.
  await page.reload();
  await decoded(0, `${base}1.png`);
  await expect.poll(() => cached('pokeapi-sprites', `${base}1.png`)).toEqual(['cors', 200]);
  expect(await cached('pokeapi-artwork', `${base}1.png`)).toBeUndefined();

  // Leave only the legacy copies for cards two and three.
  await page.evaluate(
    async ({ art, thumb }) => {
      sessionStorage.removeItem('saveData');
      const cache = await caches.open('pokeapi-artwork');
      await cache.delete(`${art}2.png`);
      await cache.delete(`${art}3.png`);
      const thumbnails = await caches.open('catalog-thumbnails');
      await thumbnails.delete(`${thumb}2.webp`);
      await thumbnails.delete(`${thumb}3.webp`);
    },
    { art, thumb }
  );
  await session.send('Network.clearBrowserCache');
  await context.setOffline(true);
  await page.reload();
  await decoded(0, `${thumb}1.webp`);
  await decoded(1, `${base}2.png`);
  await decoded(2, `${thumb}3.webp`);
  await page.evaluate(() => sessionStorage.setItem('saveData', 'true'));
  await page.reload();
  await decoded(0, `${base}1.png`);
});
