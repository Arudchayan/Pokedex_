import { expect, test } from '@playwright/test';

test('the production worker separates artwork and reuses current and legacy images offline', async ({
  page,
  context,
}) => {
  const base = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/';
  const art = `${base}other/official-artwork/`;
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
  await decoded(0, `${art}1.png`);
  await expect.poll(() => cached('pokeapi-artwork', `${art}1.png`)).toEqual(['cors', 200]);
  expect(await cached('pokeapi-sprites', `${art}1.png`)).toBeUndefined();

  await page.evaluate(() => sessionStorage.setItem('saveData', 'true'));
  await page.reload();
  await decoded(0, `${base}1.png`);
  await expect.poll(() => cached('pokeapi-sprites', `${base}1.png`)).toEqual(['cors', 200]);
  expect(await cached('pokeapi-artwork', `${base}1.png`)).toBeUndefined();

  // Leave only the legacy copies for cards two and three.
  await page.evaluate(async (art) => {
    sessionStorage.removeItem('saveData');
    const cache = await caches.open('pokeapi-artwork');
    await cache.delete(`${art}2.png`);
    await cache.delete(`${art}3.png`);
  }, art);
  await session.send('Network.clearBrowserCache');
  await context.setOffline(true);
  await page.reload();
  await decoded(0, `${art}1.png`);
  await decoded(1, `${base}2.png`);
  await decoded(2, `${art}3.png`);
  await page.evaluate(() => sessionStorage.setItem('saveData', 'true'));
  await page.reload();
  await decoded(0, `${base}1.png`);
});
