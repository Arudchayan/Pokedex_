import { test, expect } from './fixtures';
import { skipWalkthroughOnboarding, dismissWelcomeModal } from './helpers';
import { mockPokeApi } from './pokeapi';

test('Detail deep-link opens Pikachu from ?pokemon=25', async ({ page }) => {
  await skipWalkthroughOnboarding(page);
  await page.goto('/?pokemon=25');
  await dismissWelcomeModal(page);

  // Detail dialog: while loading it uses aria-label "Pokemon details";
  // after load it is labelled by the Pikachu heading.
  const detailDialog = page.locator('div[role="dialog"]').filter({
    has: page.getByRole('heading', { name: /Pikachu/i }),
  });

  await expect(
    page
      .locator('div[role="dialog"]')
      .filter({ hasText: /Loading details|Pokemon details/i })
      .or(detailDialog)
      .first()
  ).toBeVisible({ timeout: 15000 });

  await expect(detailDialog).toBeVisible({ timeout: 30000 });
  await expect(detailDialog.getByRole('heading', { name: /Pikachu/i })).toBeVisible();
  await expect(page).toHaveTitle('Pikachu · Pokédex');
  await page.keyboard.press('Escape');
  await expect(detailDialog).not.toBeVisible();
  await expect(page).toHaveTitle('Pokédex · Pokémon Field Guide & Team Builder');
});

test('Path deep-link /pokemon/25 normalizes to ?pokemon=25 and opens Pikachu', async ({ page }) => {
  await skipWalkthroughOnboarding(page);
  await page.goto('/pokemon/25');
  await dismissWelcomeModal(page);

  await expect(page).toHaveURL(/\/\?pokemon=25$/);

  const detailDialog = page.locator('div[role="dialog"]').filter({
    has: page.getByRole('heading', { name: /Pikachu/i }),
  });

  await expect(detailDialog).toBeVisible({ timeout: 30000 });
  await expect(detailDialog.getByRole('heading', { name: /Pikachu/i })).toBeVisible();
  await expect(page).toHaveTitle(/Pikachu/i);
});

test('Path deep-link /pokemon/25/ also normalizes and opens Pikachu', async ({ page }) => {
  await skipWalkthroughOnboarding(page);
  await page.goto('/pokemon/25/');
  await dismissWelcomeModal(page);

  await expect(page).toHaveURL(/\/\?pokemon=25$/);

  const detailDialog = page.locator('div[role="dialog"]').filter({
    has: page.getByRole('heading', { name: /Pikachu/i }),
  });

  await expect(detailDialog).toBeVisible({ timeout: 30000 });
  await expect(detailDialog.getByRole('heading', { name: /Pikachu/i })).toBeVisible();
});

test('Path deep-link wins over a conflicting ?pokemon from the Vercel redirect', async ({
  page,
}) => {
  await skipWalkthroughOnboarding(page);
  // Vercel merges request and destination query strings, so the cold redirect
  // lands on a URL that contains both values.
  await page.goto('/?pokemon=6&pokemonPath=25');
  await dismissWelcomeModal(page);

  await expect(page).toHaveURL(/\/\?pokemon=25$/);

  const detailDialog = page.locator('div[role="dialog"]').filter({
    has: page.getByRole('heading', { name: /Pikachu/i }),
  });

  await expect(detailDialog).toBeVisible({ timeout: 30000 });
  await expect(detailDialog.getByRole('heading', { name: /Pikachu/i })).toBeVisible();
  await expect(page).toHaveTitle(/Pikachu/i);
});

test('Compare deep-link opens comparison from ?compare=1,4', async ({ page }) => {
  await skipWalkthroughOnboarding(page);
  await page.goto('/?compare=1,4');
  await dismissWelcomeModal(page);

  const comparisonDialog = page.getByRole('dialog', { name: /Pokemon Comparison/i });
  await expect(comparisonDialog).toBeVisible({ timeout: 30000 });

  // Bulbasaur (#1) and Charmander (#4) once comparison data resolves
  await expect(comparisonDialog).toContainText(/Bulbasaur/i, { timeout: 30000 });
  await expect(comparisonDialog).toContainText(/Charmander/i, { timeout: 30000 });
});

test('sharing sends only the current comparison, leaving the sender and recipient rosters alone', async ({
  page,
  browser,
}) => {
  await skipWalkthroughOnboarding(page);
  await page.goto('/?team=25&compare=1,4,6');
  const comparison = page.getByRole('dialog', { name: 'Pokemon Comparison' });
  await comparison.getByRole('button', { name: /remove charizard/i }).click();
  await expect(comparison.getByRole('heading', { name: /charizard/i })).toHaveCount(0);
  await expect(page.getByRole('complementary', { name: 'Team builder' })).toContainText(/pikachu/i);
  const original = await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (text: string) => sessionStorage.setItem('copied', text) },
    });
    const current = new URL(location.href);
    current.searchParams.set('team_data', 'private-import');
    current.searchParams.set('search', 'private-search');
    current.hash = 'private-fragment';
    history.replaceState(history.state, '', current);
    return current.href;
  });
  await comparison.getByTitle('Share Comparison').click();
  await expect(page.getByText('Comparison link copied to clipboard!')).toBeVisible();
  const copied = await page.evaluate(() => sessionStorage.getItem('copied'));
  expect(page.url()).toBe(original);
  const link = new URL(copied!);
  expect(link.origin).toBe(new URL(original).origin);
  expect(link.pathname).toBe('/');
  expect([...link.searchParams]).toEqual([['compare', '1,4']]);
  expect(link.hash).toBe('');

  const recipient = await browser.newContext({ serviceWorkers: 'block' });
  try {
    await mockPokeApi(recipient, link.origin);
    const target = await recipient.newPage();
    await skipWalkthroughOnboarding(target);
    await target.goto(link.href);
    const view = target.getByRole('dialog', { name: 'Pokemon Comparison' });
    await expect(view.getByRole('button', { name: /remove bulbasaur/i })).toBeVisible();
    await expect(view.getByRole('button', { name: /remove charmander/i })).toBeVisible();
    await expect(view.getByRole('button', { name: /remove /i })).toHaveCount(2);
    await target.keyboard.press('Escape');
    await expect(target.getByRole('complementary', { name: 'Team builder' })).toContainText('0/6');
  } finally {
    await recipient.close();
  }
});

test('a rejected clipboard write reports failure when sharing a comparison', async ({ page }) => {
  await skipWalkthroughOnboarding(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async () => {
          throw new DOMException('Denied', 'NotAllowedError');
        },
      },
    });
  });
  await page.goto('/?compare=1,4');
  await page.getByTitle('Share Comparison').click();
  await expect(page.getByText('Failed to copy link.')).toBeVisible();
  await expect(page.getByText('Comparison link copied to clipboard!')).toHaveCount(0);
});
