import { expect, test, type Page } from '@playwright/test';
import { skipWalkthroughOnboarding } from './helpers';

const member = (id: number, name: string, selectedItem: string) => ({
  id,
  name,
  selectedItem,
  types: ['grass'],
  flavorText: '',
  imageUrl: '',
  shinyImageUrl: '',
});
const original = member(1, 'bulbasaur', 'Berry');
const restored = member(2, 'ivysaur', 'Leftovers');

async function restore(page: Page, pokemon: typeof original) {
  await page.getByRole('button', { name: 'Tools', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Data Management' }).click();
  await page.getByPlaceholder('Paste JSON here...').fill(
    JSON.stringify({
      version: '1.0',
      timestamp: new Date().toISOString(),
      theme: 'dark',
      team: [pokemon],
      favorites: [pokemon.id],
      savedTeams: [{ id: pokemon.name, name: pokemon.name, team: [pokemon], updatedAt: 123 }],
    })
  );
  await page.getByRole('button', { name: 'Restore Backup' }).click();
  await page.getByRole('button', { name: 'Confirm Restore' }).click();
  await expect(page.getByPlaceholder('Paste JSON here...')).toHaveValue('');
  await page.keyboard.press('Escape');
}

test('a second tab cannot undo a restore by searching or editing its previous roster', async ({
  page,
  context,
}) => {
  await skipWalkthroughOnboarding(page);
  await context.route('**/graphql.pokeapi.co/**', (route) =>
    route.fulfill({
      json: {
        data: {
          pokemon: [original, restored].map(({ id, name }) => ({
            id,
            name,
            pokemontypes: [{ type: { name: 'grass' } }],
            pokemonspecy: { pokemonspeciesflavortexts: [{ flavor_text: name }] },
            pokemonstats: [{ base_stat: 60, stat: { name: 'speed' } }],
            pokemonabilities: [{ ability: { name: 'overgrow' } }],
          })),
        },
      },
    })
  );
  await page.goto('/');
  await restore(page, original);
  const other = await context.newPage();
  await other.goto('/?team=1');
  const builder = other.getByLabel('Team builder', { exact: true });
  await expect(builder).toContainText(/bulbasaur/i);
  await restore(page, restored);
  const reload = other.getByRole('button', { name: 'Reload latest data' });
  await expect(reload).toBeVisible();
  await other.locator('#main-search').fill('ivysaur');
  await other
    .locator('[data-poke-id="2"]')
    .getByRole('button', { name: 'Add to team', exact: true })
    .click();
  await expect(builder).not.toContainText(/ivysaur/i);
  const read = () =>
    other.evaluate(() => JSON.parse(localStorage.getItem('pokedex-storage')!).state);
  const expected = {
    team: [2],
    favorites: [2],
    teamCustomizations: { 2: { selectedItem: 'Leftovers' } },
    savedTeams: [{ id: 'ivysaur', team: [{ id: 2, selectedItem: 'Leftovers' }] }],
  };
  expect(await read()).toMatchObject(expected);
  await reload.click();
  await expect(builder).toContainText(/ivysaur/i);
  await expect(reload).toHaveCount(0);
  expect(new URL(other.url()).searchParams.has('team')).toBe(false);
  expect(await read()).toMatchObject(expected);
});
