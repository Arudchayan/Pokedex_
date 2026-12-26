import { test, expect, type Page } from './fixtures';
import { skipWalkthroughOnboarding } from './helpers';

async function openGameHub(page: Page) {
  await page.getByRole('button', { name: 'Tools', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Game Hub' }).click();
  await expect(page.getByRole('heading', { name: 'Game Suite' })).toBeVisible();
}

test('Tools and the drawer group the same destinations and keep external play separate', async ({
  page,
}) => {
  await skipWalkthroughOnboarding(page);
  await page.goto('/');
  const titles = ['Reference', 'Calculators', 'Challenges', 'Settings & help'];
  for (const width of [1440, 320]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
    if (width === 320) await page.keyboard.press('Shift+t');
    await page
      .getByRole('button', { name: width === 320 ? 'Open navigation menu' : 'Tools', exact: true })
      .click();
    const directory =
      width === 320
        ? page.getByRole('dialog', { name: 'Navigation menu' })
        : page.getByRole('menu', { name: 'Tools' });
    for (const name of titles)
      await expect(directory.getByRole('group', { name, exact: true })).toHaveCount(1);
    const challenges = directory.getByRole('group', { name: 'Challenges' });
    await challenges.getByRole(width === 320 ? 'button' : 'menuitem', { name: 'Game Hub' }).click();
    const hub = page.getByRole('dialog', { name: 'Game Suite' });
    await expect(hub.locator('[data-game]')).toHaveCount(8);
    const external = hub.getByRole('link', { name: /Pokémon Showdown/ });
    await expect(external).toHaveAttribute('href', 'https://play.pokemonshowdown.com/');
    await expect(external).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(external).toHaveAttribute('target', '_blank');
    await page.keyboard.press('Shift+Tab');
    await expect(external).toBeFocused();
    await expect(external).toBeInViewport({ ratio: 0.98 });
    expect(await hub.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(hub).toHaveCount(0);
  }
});

test('explains the outage and disables games that need Pokémon data', async ({ page }) => {
  await skipWalkthroughOnboarding(page);
  await page.route('**/graphql.pokeapi.co/**', (route) => route.abort('failed'));
  await page.goto('/');

  await expect(page.getByText('Failed to fetch Pokemon data.')).toBeVisible({ timeout: 45000 });
  await openGameHub(page);

  const hub = page.getByRole('dialog', { name: 'Game Suite' });
  await expect(hub.getByText('Game data is unavailable')).toBeVisible();
  await expect(page.locator('[data-game="whosthat"]')).toBeDisabled();
  await expect(page.locator('[data-game="move"]')).toBeEnabled();

  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Game Suite' })).toHaveCount(0);
});

test('Escape leaves a loaded game and restores focus to its card', async ({ page }) => {
  await skipWalkthroughOnboarding(page);
  await page.goto('/');
  await expect(
    page.getByRole('button', { name: /View details for Bulbasaur/i }).first()
  ).toBeVisible({ timeout: 45000 });
  await openGameHub(page);

  await page.locator('[data-game="whosthat"]').click();
  const game = page.getByRole('dialog', { name: /Who's That Pokémon\? game/ });
  await expect(game.getByRole('button', { name: 'Need a Hint?' })).toBeVisible({ timeout: 20000 });

  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Game Suite' })).toBeVisible();
  await expect(page.locator('[data-game="whosthat"]')).toBeFocused();
});

test('bounds a game whose data never resolves and lets the player leave', async ({ page }) => {
  await skipWalkthroughOnboarding(page);
  await page.goto('/');
  await expect(
    page.getByRole('button', { name: /View details for Bulbasaur/i }).first()
  ).toBeVisible({ timeout: 45000 });

  // The list loaded; make every later detail request fail so the game never becomes ready.
  await page.route('**/graphql.pokeapi.co/**', (route) => route.abort('failed'));
  await openGameHub(page);

  await page.locator('[data-game="pokedle"]').click();
  const game = page.getByRole('dialog', { name: /Pokédle game/ });
  await expect(game.getByRole('button', { name: 'Back to games' })).toBeVisible();
  await expect(game.getByRole('status')).toHaveCount(1);

  await expect(game.getByRole('alert')).toBeVisible({ timeout: 20000 });
  await expect(game.getByRole('button', { name: 'Retry' })).toBeFocused();

  await game.getByRole('button', { name: 'Back to games' }).click();
  await expect(page.getByRole('heading', { name: 'Game Suite' })).toBeVisible();
  await expect(page.locator('[data-game="pokedle"]')).toBeFocused();
});
