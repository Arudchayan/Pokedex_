import { test, expect } from './fixtures';
import { skipWalkthroughOnboarding } from './helpers';
import { catalog, species } from './pokeapi';

test.beforeEach(async ({ page }) => {
  await page.route('https://graphql.pokeapi.co/v1beta2', (route) =>
    route.request().postData()?.includes('FetchItems')
      ? route.fulfill({ json: { data: { item: [] } } })
      : route.fallback()
  );
});

test('the sidebar shows all matchups and switches modes by keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  await skipWalkthroughOnboarding(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Team builder', exact: true })).toBeVisible();
  for (const id of [1, 4, 6, 7, 25]) {
    if (id === 25) await page.locator('#main-search').fill('#25');
    await page
      .locator(`[data-poke-id="${id}"]`)
      .getByRole('button', { name: /add to team/i })
      .click();
  }
  await page.getByRole('button', { name: 'Show Details', exact: true }).click();
  const grid = page.getByRole('region', { name: 'Coverage Analysis' });
  const rock = grid.getByRole('row').filter({ hasText: /^rock/i });
  await expect(rock.getByRole('cell').nth(2)).toHaveAccessibleName('4× damage');
  await expect(rock.getByRole('cell').nth(5)).toHaveText('2');
  const fits = async () => {
    await expect(grid.getByRole('rowheader')).toHaveCount(18);
    expect(await grid.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  };
  await fits();
  await grid.getByRole('button', { name: 'Offensive' }).press('Space');
  await expect(grid.getByText('Type estimate', { exact: true })).toHaveCount(5);
  await expect(rock.getByRole('cell').last()).toHaveText('2');
  await fits();
  const edit = grid.getByRole('button', { name: /edit moves for charmander/i });
  await edit.press('Enter');
  await expect(page.getByRole('dialog', { name: /edit charmander/i })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(edit).toBeFocused();
});

test('the narrow builder focuses one title and shows all six teammates', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await skipWalkthroughOnboarding(page);
  const pokemon = catalog([
    ...['bulbasaur', 'ivysaur', 'venusaur'].map((name, i) =>
      species(i + 1, name, 'overgrow', 'grass', 'poison')
    ),
    species(4, 'charmander', 'blaze', 'fire'),
    species(5, 'charmeleon', 'blaze', 'fire'),
    species(6, 'charizard', 'blaze', 'fire', 'flying'),
  ]);
  await page.route('https://graphql.pokeapi.co/v1beta2', (route) =>
    route.request().postData()?.includes('fetchAllPokemon')
      ? route.fulfill({ json: { data: { pokemon } } })
      : route.fallback()
  );
  await page.goto('/?team=1,2,3,4,5,6');
  await page
    .getByRole('banner')
    .getByRole('button', { name: /^Team: 6\/6/ })
    .click();
  await page.getByRole('button', { name: /open full team builder/i }).click();
  const dialog = page.getByRole('dialog', { name: 'Team Builder' });
  const roster = dialog.getByRole('article');
  await expect(roster).toHaveCount(6);
  await expect(dialog.getByRole('heading', { name: /team builder/i })).toBeFocused();
  await expect(roster.first()).toBeInViewport({ ratio: 1 });
  await expect(roster.last()).toBeInViewport({ ratio: 1 });
  await dialog.getByRole('button', { name: 'Show Details' }).click();
  const grid = dialog.getByRole('region', { name: 'Coverage Analysis' });
  await grid.getByRole('button', { name: 'Offensive' }).click();
  await expect(grid.getByText('Type estimate', { exact: true })).toHaveCount(6);
  expect(await grid.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const edit = grid.getByRole('button', { name: /edit moves for charizard/i });
  await edit.click();
  await expect(page.getByRole('dialog', { name: /edit charizard/i })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(edit).toBeFocused();
});
