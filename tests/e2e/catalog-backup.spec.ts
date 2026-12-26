import { expect, test } from './fixtures';
import { skipWalkthroughOnboarding } from './helpers';
import { catalog, species } from './pokeapi';

test('a truncated first response offers the backup on demand and allows a live retry', async ({
  page,
}) => {
  await skipWalkthroughOnboarding(page);
  let snapshotRequests = 0;
  page.on('request', (request) => {
    if (request.url().includes('/catalog/')) snapshotRequests++;
  });
  let partial = true;
  await page.route('**/graphql.pokeapi.co/**', (route) => {
    if (!partial || !route.request().postData()?.includes('fetchAllPokemon'))
      return route.fallback();
    return route.fulfill({ json: { data: { pokemon: catalog().slice(0, 1000) } } });
  });
  await page.goto('/');
  const backup = page.getByRole('button', { name: 'Browse backup catalog' });
  await expect(backup).toBeEnabled();
  await expect(page.getByRole('gridcell')).toHaveCount(0);
  expect(snapshotRequests).toBe(0);
  partial = false;
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.locator('.guide-total')).toContainText('1,025');
  await expect(page.getByRole('gridcell').first()).toContainText(/bulbasaur/i);
  await expect(backup).toHaveCount(0);
  expect(snapshotRequests).toBe(0);
});

test('a first visit can browse a dated backup and return to live data without losing favorites', async ({
  page,
}) => {
  await skipWalkthroughOnboarding(page);
  await page.addInitScript(() => {
    localStorage.setItem(
      'pokedex-storage',
      JSON.stringify({
        state: {
          team: [25],
          favorites: [4],
          teamCustomizations: { 25: { selectedItem: 'Leftovers' } },
        },
        version: 1,
      })
    );
  });
  let mode: 'outage' | 'partial' | 'complete' = 'outage';
  let snapshotRequests = 0;
  await page.route('**/graphql.pokeapi.co/**', (route) => {
    if (!route.request().postData()?.includes('fetchAllPokemon')) return route.fallback();
    if (mode === 'outage') return route.abort();
    const pokemon = Array.from({ length: 1025 }, (_, i) =>
      species(i + 1, `fixture-${i + 1}`, 'overgrow', 'grass')
    );
    pokemon[0] = species(1, 'bulbasaur', 'overgrow', 'grass', 'poison');
    pokemon[3] = species(4, 'charmander', 'blaze', 'fire');
    pokemon[24] = species(25, 'pikachu', 'static', 'electric');
    if (mode === 'partial')
      return route.fulfill({ json: { data: { pokemon: pokemon.slice(0, 1000) } } });
    return route.fulfill({ json: { data: { pokemon } } });
  });
  await page.route('**/catalog/*.ndjson', (route) => {
    snapshotRequests++;
    return snapshotRequests === 1
      ? route.fulfill({ contentType: 'text/plain', body: '{}' })
      : route.continue();
  });
  await page.goto('/');
  const backup = page.getByRole('button', { name: 'Browse backup catalog' });
  await expect(backup).toBeEnabled({ timeout: 15000 });
  expect(snapshotRequests).toBe(0);
  await page.setViewportSize({ width: 320, height: 568 });
  const header = page.getByRole('banner');
  await expect(page.getByText(/PokéAPI data from/)).toBeInViewport({ ratio: 1 });
  await backup.press('Enter');
  await expect(page.getByText(/Could not load the backup/).last()).toBeVisible();
  await expect(page.getByText(/Could not load the backup/).last()).toBeInViewport({ ratio: 1 });
  await expect(backup).toBeFocused();
  await expect(page.getByRole('button', { name: 'Retry', exact: true })).toBeEnabled();
  await backup.press('Space');
  await expect(page.getByText(/Backup catalog from/)).toBeVisible();
  await expect(page.locator('.guide-total')).toContainText('1,025');
  await expect(page.getByRole('region', { name: 'Pokemon results' })).toBeFocused();
  await page.setViewportSize({ width: 1280, height: 720 });
  const team = page.getByRole('complementary', { name: 'Team builder' });
  await expect(team).toContainText(/pikachu/i);
  await expect(
    page.getByRole('button', { name: /Remove charmander from favorites/i })
  ).toBeVisible();
  const search = page.locator('#main-search');
  await search.fill('#1025');
  await expect(page.getByRole('gridcell').first()).toContainText(/pecharunt/i);
  await search.fill('bulbasaur');
  await page.getByRole('button', { name: /Add bulbasaur to favorites/i }).click();
  await search.clear();
  mode = 'partial';
  await page.setViewportSize({ width: 320, height: 568 });
  const refresh = page.getByRole('button', { name: 'Refresh live catalog' });
  await refresh.press('Enter');
  const message = page.getByText(/Live catalog unavailable/);
  await expect(message).toBeVisible();
  await expect(refresh).toBeFocused();
  await expect(refresh).toBeInViewport({ ratio: 1 });
  await expect(message).toBeInViewport({ ratio: 1 });
  const banner = (await header.boundingBox())!;
  expect((await message.boundingBox())!.y).toBeGreaterThanOrEqual(banner.y + banner.height);
  await expect(page.locator('.guide-total')).toContainText('1,025');
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(team).toContainText(/pikachu/i);
  mode = 'complete';
  await refresh.press('Enter');
  await expect(page.getByText(/Backup catalog from/)).toHaveCount(0);
  await expect(page.getByText(/Live catalog unavailable/)).toHaveCount(0);
  await expect(page.locator('.guide-total')).toContainText('1,025');
  await expect(page.locator('[data-poke-id="2"]')).toContainText(/fixture/i);
  await expect(team).toContainText(/pikachu/i);
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('pokedex-storage')!).state)
  ).toMatchObject({
    team: [25],
    teamCustomizations: { 25: { selectedItem: 'Leftovers' } },
    favorites: expect.arrayContaining([1, 4]),
  });
  await expect(
    page.getByRole('button', { name: /Remove bulbasaur from favorites/i })
  ).toBeVisible();
  expect(snapshotRequests).toBe(2);
});

test('a successful first load never requests the backup', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/catalog/')) requests.push(request.url());
  });
  await page.goto('/');
  await expect(page.getByRole('gridcell').first()).toContainText(/bulbasaur/i);
  await expect(page.getByRole('button', { name: 'Browse backup catalog' })).toHaveCount(0);
  expect(requests).toEqual([]);
});
