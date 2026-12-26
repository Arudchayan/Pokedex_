import { expect, test } from '@playwright/test';

test('walkers keep legacy offline images and cache new assets without opaque padding', async ({
  page,
  context,
}) => {
  const base = 'https://raw.githubusercontent.com/Arudchayan/vscode-pokemon/main/media/gen3/';
  const legacy = `${base}mudkip/default_walk_8fps.gif`;
  const fresh = `${base}treecko/default_walk_8fps.gif`;
  const session = await context.newCDPSession(page);
  await session.send('Network.enable');
  await page.goto('/favicon.ico');
  await page.evaluate(async (url) => {
    const cache = await caches.open('walkers-sprites');
    const opaque = await fetch(url, { mode: 'no-cors' });
    if (opaque.type !== 'opaque') throw Error('Expected a legacy opaque walker');
    await cache.put(url, opaque);
  }, legacy);
  await page.addInitScript(() => {
    localStorage.setItem(
      'pokedex_walkers_settings_v1',
      JSON.stringify({
        enabled: true,
        count: 2,
        rosterMode: 'choose',
        chosenSpecies: ['mudkip', 'treecko'],
      })
    );
    Object.defineProperty(navigator, 'connection', {
      value: Object.assign(new EventTarget(), { saveData: false, effectiveType: '4g' }),
    });
  });
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const decode = async (url: string) => {
    const image = page.locator(`img[src="${url}"]`);
    await expect(image).toBeVisible();
    await image.evaluate((img: HTMLImageElement) => img.decode());
  };
  const stored = (url: string) =>
    page.evaluate(async (key) => {
      const res = await caches.match(key, { cacheName: 'walkers-sprites' });
      return res && [res.type, res.status];
    }, url);
  await decode(legacy);
  await decode(fresh);
  await expect.poll(() => stored(fresh)).toEqual(['cors', 200]);
  expect(await stored(legacy)).toEqual(['opaque', 0]);
  await session.send('Network.clearBrowserCache');
  await context.setOffline(true);
  await page.reload();
  await decode(legacy);
  await decode(fresh);
});
