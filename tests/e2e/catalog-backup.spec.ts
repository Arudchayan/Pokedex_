import { expect, test } from './fixtures';
import { skipWalkthroughOnboarding } from './helpers';

test('a first visit can browse a dated backup and return to live data without losing favorites', async ({
  page,
}) => {
  await skipWalkthroughOnboarding(page);
  let offline = true;
  let snapshotRequests = 0;
  await page.route('**/graphql.pokeapi.co/**', (route) =>
    offline ? route.abort() : route.fallback()
  );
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
  await backup.press('Enter');
  await expect(page.getByText(/Could not load the backup/).last()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retry', exact: true })).toBeEnabled();
  await backup.press('Space');
  await expect(page.getByText(/Backup catalog from/)).toBeVisible();
  await expect(page.locator('.guide-total')).toContainText('1,025');
  await expect(page.getByRole('region', { name: 'Pokemon results' })).toBeFocused();
  const search = page.locator('#main-search');
  await search.fill('#1025');
  await expect(page.getByRole('gridcell').first()).toContainText(/pecharunt/i);
  await search.fill('bulbasaur');
  await page.getByRole('button', { name: /Add bulbasaur to favorites/i }).click();
  await search.clear();
  offline = false;
  await page.getByRole('button', { name: 'Refresh live catalog' }).click();
  await expect(page.getByText(/Backup catalog from/)).toHaveCount(0);
  await expect(page.locator('.guide-total')).toContainText(/Showing\s+5 Pokémon/);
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
