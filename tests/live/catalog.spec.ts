import { expect, test } from '@playwright/test';

test('a cold offline launch retains the catalog and refreshes on reconnect', async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const initialRequest = page.waitForRequest(
    (request) => !!request.postData()?.includes('fetchAllPokemon'),
    { timeout: 30_000 }
  );
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  // The shipped client sends MAX_POKEMON_ID as the query limit.
  const { limit } = (await initialRequest).postDataJSON().variables;
  expect(limit).toBeGreaterThanOrEqual(1025);
  const total = limit.toLocaleString('en-US');
  const results = page.getByRole('region', { name: 'Pokemon results' });
  const cards = results.getByRole('button', { name: /^View details for/ });
  await expect(page.locator('.guide-total')).toContainText(total);
  await page.waitForFunction(
    async () => {
      const registration = await navigator.serviceWorker.ready;
      return registration.active?.state === 'activated';
    },
    undefined,
    { timeout: 30_000 }
  );
  const cachedFonts = await page.evaluate(async () => {
    const requests = await Promise.all(
      (await caches.keys()).map(async (key) => (await caches.open(key)).keys())
    );
    return requests
      .flat()
      .map((request) => new URL(request.url).pathname)
      .filter((path) => path.endsWith('.woff2'));
  });
  for (const family of ['inter', 'space-grotesk']) {
    expect(cachedFonts).toContain(`/fonts/${family}/files/${family}-latin-wght-normal.woff2`);
  }

  const search = page.locator('#main-search');
  await search.fill('Mr. Mime');
  await expect(cards.first()).toHaveAccessibleName(/mr-mime/i);
  await search.fill('#0025');
  await expect(cards).toHaveCount(1);
  await results.getByRole('button', { name: /add pikachu to favorites/i }).click();
  await results.getByRole('button', { name: /add to team/i }).click();
  const team = page.getByRole('complementary', { name: /team builder/i });
  await expect(team).toContainText(/pikachu/i);
  await page.getByRole('button', { name: 'Clear search' }).click();

  // Age only the isolated browser context's catalog. Wait for the write to commit
  // and remove URL state so reload really exercises persisted team membership.
  const entries = await page.evaluate(() => {
    history.replaceState(null, '', '/');
    return new Promise<number>((resolve, reject) => {
      const open = indexedDB.open('keyval-store');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const transaction = db.transaction('keyval', 'readwrite');
        const store = transaction.objectStore('keyval');
        const rows = store.get('pokedex_master_list_v2');
        store.put(1, 'pokedex_master_list_timestamp');
        transaction.oncomplete = () => {
          db.close();
          resolve(rows.result?.length);
        };
        transaction.onabort = () => reject(transaction.error);
      };
    });
  });
  expect(entries).toBe(limit);
  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('.guide-total')).toContainText(total);
  await page.getByRole('button', { name: /show favorites only/i }).click();
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toHaveAccessibleName(/pikachu/i);
  await expect(team).toContainText(/pikachu/i);

  const refresh = page.waitForResponse(
    (response) => response.ok() && !!response.request().postData()?.includes('fetchAllPokemon'),
    { timeout: 30_000 }
  );
  await context.setOffline(false);
  const payload = await (await refresh).json();
  expect(payload.errors).toBeUndefined();
  expect(payload.data.pokemon).toHaveLength(entries);
  await page.setViewportSize({ width: 390, height: 844 });
  await cards.first().click();
  const detail = page.getByRole('dialog');
  await expect(detail.getByRole('heading', { name: /pikachu/i })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(detail).not.toBeVisible();
  expect(errors).toEqual([]);
});
