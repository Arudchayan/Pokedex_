import { test, expect } from './fixtures';

test('evolution paths fit a phone and link to the item index and related profiles', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const chain = [
    { id: 172, name: 'pichu', evolves_from_species_id: null, pokemonevolutions: [] },
    {
      id: 25,
      name: 'pikachu',
      evolves_from_species_id: 172,
      pokemonevolutions: [{ evolutiontrigger: { name: 'level-up' }, min_happiness: 220 }],
    },
    {
      id: 26,
      name: 'raichu',
      evolves_from_species_id: 25,
      pokemonevolutions: [
        { evolutiontrigger: { name: 'use-item' }, item: { name: 'thunder-stone' } },
        {
          evolutiontrigger: { name: 'use-item' },
          item: { name: 'thunder-stone' },
          targetForm: { name: 'raichu-alola' },
          region: { name: 'alola' },
        },
      ],
    },
  ];
  await page.route('https://graphql.pokeapi.co/v1beta2', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const { query, variables } = route.request().postDataJSON();
    if (query.includes('FetchItemDex'))
      return route.fulfill({
        json: { data: { item: [{ id: 83, name: 'thunder-stone', itemeffecttexts: [] }] } },
      });
    if (!query.includes('getPokemonDetails')) return route.fallback();
    const { id, name } = chain.find((entry) => entry.id === variables.id)!;
    await route.fulfill({
      json: {
        data: {
          pokemonspecies: [
            {
              id,
              name,
              pokemonspeciesnames: [],
              pokemonspeciesflavortexts: [],
              evolutionchain: { pokemonspecies: chain },
              pokemons: [
                {
                  id,
                  name,
                  height: 4,
                  weight: 60,
                  is_default: true,
                  pokemontypes: [{ type: { name: 'electric' } }],
                  pokemonstats: [],
                  pokemonabilities: [],
                  pokemonsprites: [],
                },
              ],
            },
          ],
        },
      },
    });
  });
  await page.goto('/');
  await page.locator('#main-search').fill('#25');
  await page.getByRole('button', { name: /view details for pikachu/i }).click();
  const paths = page.getByRole('list', { name: 'Evolution paths' });
  await expect(paths.getByRole('button', { name: /pikachu viewing/i })).toBeDisabled();
  await expect(paths.getByText('High friendship')).toBeVisible();
  await expect(paths.getByText('Form: Raichu Alola')).toBeVisible();
  const stone = paths.getByRole('button', { name: /thunder stone/i }).first();
  await stone.scrollIntoViewIfNeeded();
  expect(
    await paths.evaluate((el) =>
      [el, ...el.querySelectorAll('*')].every(
        (node) => !node.clientWidth || node.scrollWidth <= node.clientWidth + 1
      )
    )
  ).toBe(true);
  await stone.press('Enter');
  const items = page.getByRole('dialog', { name: 'Item Dex' });
  await expect(items.getByRole('heading', { name: /thunder stone/i })).toBeVisible();
  await expect(items.getByLabel('Search items')).toHaveValue('thunder stone');
  await items.getByRole('button', { name: 'Close' }).press('ArrowLeft');
  await page.keyboard.press('Escape');
  await expect(stone).toBeFocused();
  await paths.getByRole('button', { name: /^raichu$/i }).press('Space');
  await expect(page.getByRole('heading', { name: /^raichu$/i })).toBeVisible();
  await expect(paths.getByRole('button', { name: /raichu viewing/i })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Close', exact: true })).toBeFocused();
});
