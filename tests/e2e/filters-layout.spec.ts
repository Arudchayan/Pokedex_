import { test, expect, type Locator, type Page } from './fixtures';
import { skipWalkthroughOnboarding } from './helpers';
import { catalog } from './pokeapi';

const GRAPHQL_URL = 'https://graphql.pokeapi.co/v1beta2';
const STAT_NAMES = ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed'];
const MIN_VISIBLE_HEIGHT = 80;
const MIN_READABLE_CARD_WIDTH = 140;

type MockPokemon = {
  id: number;
  name: string;
  pokemontypes: { type: { name: string } }[];
  pokemonspecy: { pokemonspeciesflavortexts: { flavor_text: string }[] };
  pokemonstats: { base_stat: number; stat: { name: string } }[];
  pokemonabilities: { ability: { name: string } }[];
};

const makePokemon = (id: number, name: string, types: string[]): MockPokemon => ({
  id,
  name,
  pokemontypes: types.map((type) => ({ type: { name: type } })),
  pokemonspecy: { pokemonspeciesflavortexts: [{ flavor_text: `${name} flavor text.` }] },
  pokemonstats: STAT_NAMES.map((stat) => ({ base_stat: 60, stat: { name: stat } })),
  pokemonabilities: [{ ability: { name: 'overgrow' } }],
});

const POKEMON_FIXTURE = catalog([
  makePokemon(1, 'bulbasaur', ['grass', 'poison']),
  makePokemon(2, 'ivysaur', ['grass', 'poison']),
  makePokemon(3, 'venusaur', ['grass', 'poison']),
  makePokemon(4, 'charmander', ['fire']),
  makePokemon(5, 'charmeleon', ['fire']),
  makePokemon(6, 'charizard', ['fire', 'flying']),
  makePokemon(7, 'squirtle', ['water']),
  makePokemon(8, 'wartortle', ['water']),
]);

/**
 * Serve catalog and matching species details locally. Abort unrelated GraphQL calls.
 */
const stubCatalogQuery = (page: Page, status: number, body: string, variants: MockPokemon[] = []) =>
  page.route(GRAPHQL_URL, async (route) => {
    if (route.request().method() !== 'POST') {
      await route.fallback();
      return;
    }

    let query = '';
    try {
      query = (route.request().postDataJSON() as { query?: string }).query ?? '';
    } catch {
      // A request without a JSON body cannot be the catalog query.
    }

    if (query.includes('getPokemonDetails')) {
      const { id } = route.request().postDataJSON().variables;
      const entry = POKEMON_FIXTURE.find((item) => item.id === id);
      const pokemonspecies = entry
        ? [
            {
              id,
              name: entry.name,
              pokemonspeciesnames: [{ genus: 'Test Pokémon' }],
              ...entry.pokemonspecy,
              pokemons: [
                {
                  ...entry,
                  is_default: true,
                  height: 10,
                  weight: 100,
                  pokemonsprites: [
                    {
                      sprites: {
                        versions: {
                          'generation-ii': {
                            gold: {
                              front_default: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-ii/gold/${id}.png`,
                              front_shiny: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-ii/gold/shiny/${id}.png`,
                            },
                          },
                        },
                      },
                    },
                  ],
                },
                ...variants.map((variant) => ({
                  ...variant,
                  is_default: false,
                  height: 3,
                  weight: 3,
                })),
              ],
            },
          ]
        : [];
      await route.fulfill({ json: { data: { pokemonspecies } } });
      return;
    }

    if (!query.includes('fetchAllPokemon')) {
      await route.abort();
      return;
    }

    await route.fulfill({ status, contentType: 'application/json', body });
  });

const mockCatalogQuery = (page: Page) =>
  stubCatalogQuery(page, 200, JSON.stringify({ data: { pokemon: POKEMON_FIXTURE } }));

const failCatalogQuery = (page: Page) =>
  stubCatalogQuery(page, 500, JSON.stringify({ errors: [{ message: 'Mock catalog failure' }] }));

test('a first visit supports number lookup, favorites and recovery without a tour', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await mockCatalogQuery(page);
  await page.goto('/');
  const search = page.locator('#main-search');
  const team = page.getByRole('banner').getByRole('button', { name: /^Team: 0\/6/ });
  await expect(team).toBeVisible();
  await team.click();
  await expect(page.getByRole('dialog', { name: 'Team Builder' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(team).toBeFocused();
  const favorites = page.getByRole('button', { name: 'Show favorites only' });
  await expect(favorites).toHaveAccessibleName(/^Favorites 0 /);
  const controls = page.locator('.guide-views button, .guide-favorites');
  await expect(controls).toHaveCount(5);
  for (const control of await controls.all()) {
    const bounds = await control.boundingBox();
    expect(bounds?.width).toBeGreaterThanOrEqual(36);
    expect(bounds?.height).toBeGreaterThanOrEqual(36);
  }
  const results = page.getByRole('region', { name: 'Pokemon results' });
  const details = results.getByRole('button', { name: /^View details for/i });
  const expectFullCatalog = async () => {
    await expect(page.locator('.guide-total')).toContainText('1,025');
    await expect(results.getByRole('grid')).toHaveAttribute('aria-rowcount', '513');
    for (const { name, id } of POKEMON_FIXTURE.slice(0, 8)) {
      await expect(details.nth(id - 1)).toHaveAccessibleName(
        new RegExp(`View details for ${name}`, 'i')
      );
    }
  };
  await search.fill('#0004');
  await expect(details).toHaveCount(1);
  await expect(details).toHaveAccessibleName(/charmander/i);
  await results.getByRole('button', { name: /add charmander to favorites/i }).click();
  await expect(favorites).toHaveAccessibleName(/^Favorites 1 /);
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expectFullCatalog();
  await favorites.click();
  await expect(favorites).toHaveAttribute('aria-pressed', 'true');
  await expect(details).toHaveCount(1);
  await search.fill('squirtle');
  await expect(details).toHaveCount(0);
  await results.getByRole('button', { name: 'Clear Filters' }).click();
  await expect(favorites).toHaveAttribute('aria-pressed', 'false');
  await expectFullCatalog();
  await expect(search).toHaveValue('');
  await expect(search).toBeFocused();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
});

test('long form names, three-digit stats and type defenses fit a narrow profile', async ({
  page,
}) => {
  const form = makePokemon(10034, 'charizard-mega-x', ['fire', 'dragon']);
  form.pokemonstats[1].base_stat = 130;
  await stubCatalogQuery(page, 200, JSON.stringify({ data: { pokemon: POKEMON_FIXTURE } }), [form]);
  await page.setViewportSize({ width: 768, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: /view details for charizard/i }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Forms & Variants' }).click();
  const variant = dialog.getByRole('button', { name: /^mega x$/i });
  await variant.click();
  await expect(variant).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByRole('heading', { name: /charizard-mega-x/i })).toBeVisible();
  for (const width of [768, 320]) {
    if (width === 320) await page.setViewportSize({ width, height: 568 });
    const stat = dialog.locator('.species-stats').getByText('130', { exact: true });
    await expect(stat).toBeVisible();
    expect(
      await stat.evaluate(
        (el) =>
          el.clientHeight <= parseFloat(getComputedStyle(el).lineHeight) &&
          el.scrollWidth <= el.clientWidth
      )
    ).toBe(true);
    expect(await variant.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    const defenses = dialog.locator('.species-defenses');
    await expect(defenses).toContainText(/2× Weak to.*ground/i);
    await expect(defenses).toContainText(/0.25× Strongly resists.*grass/i);
    await expectNoHorizontalOverflow(page);
  }
});

test('species profile keeps one illustration and an opaque sprite label on both surfaces', async ({
  page,
}) => {
  await mockCatalogQuery(page);
  await page.goto('/');
  for (const width of [1440, 320]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
    if (width === 320) await page.keyboard.press('Shift+t');
    await page.getByRole('button', { name: /view details for bulbasaur/i }).click();
    const dialog = page.getByRole('dialog', { name: /bulbasaur/i });
    const header = dialog.locator('.species-header');
    const art = header.locator('img');
    await expect(art).toHaveCount(1);
    await expect(art).toBeInViewport();
    await expect(header.getByText('Generation I')).toBeVisible();
    const label = header.getByText('Sprite Style', { exact: true });
    await expect(label).toHaveCSS('opacity', '1');
    expect(
      await label.evaluate(
        (el) => getComputedStyle(el).color === getComputedStyle(el.closest('header')!).color
      )
    ).toBe(true);
    await header.getByLabel('Sprite Style').selectOption('Gen 2: Gold');
    await expect(art).toHaveAttribute('src', /gold\/1.png$/);
    await header.getByLabel('Toggle shiny').click();
    await expect(art).toHaveAttribute('src', /gold\/shiny\/1.png$/);
    await expect(header.getByLabel('Toggle shiny')).toHaveAttribute('aria-pressed', 'true');
    expect(
      await dialog.evaluate(
        (el) => el.firstElementChild!.scrollWidth <= el.firstElementChild!.clientWidth
      )
    ).toBe(true);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  }
});

for (const touch of [true, false]) {
  test.describe(touch ? 'Touch catalog' : 'Desktop catalog', () => {
    test.use({
      hasTouch: touch,
      isMobile: touch,
      viewport: touch ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    });
    test('independent card actions, detail navigation and ordered team export survive reload', async ({
      page,
    }) => {
      const activate = (control: Locator) => (touch ? control.tap() : control.click());
      await mockCatalogQuery(page);
      await page.goto('/');
      const search = page.locator('#main-search');
      await search.fill('char');
      const cards = page.getByRole('gridcell');
      await expect(cards).toHaveCount(3);
      const first = cards.first();
      await activate(first.getByRole('button', { name: /add charmander to favorites/i }));
      for (const index of [2, 0]) {
        await activate(cards.nth(index).getByRole('button', { name: /add to team/i }));
        await expect(
          cards.nth(index).getByRole('button', { name: /remove from team/i })
        ).toBeVisible();
      }
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await activate(first.getByRole('button', { name: /view details for charmander/i }));
      const detail = page.getByRole('dialog');
      await expect(detail.getByRole('heading', { name: /charmander/i })).toBeVisible();
      const stats = detail.getByRole('button', { name: /Base Stats \(Total:/ });
      const panelId = await stats.getAttribute('aria-controls');
      expect(panelId).toBeTruthy();
      const statPanel = detail.locator(`[id="${panelId}"]`);
      await expect(statPanel).toBeVisible();
      await activate(stats);
      await expect(stats).toHaveAttribute('aria-expanded', 'false');
      await expect(statPanel).toBeHidden();
      await activate(stats);
      await expect(stats).toHaveAttribute('aria-expanded', 'true');
      await expect(statPanel).toBeVisible();
      await activate(detail.getByRole('button', { name: /Next Pok[eé]mon/i }));
      await expect(detail.getByRole('heading', { name: /charmeleon/i })).toBeVisible();
      await activate(detail.getByRole('button', { name: 'Close', exact: true }));
      await expect(search).toHaveValue('char');
      await expect(cards).toHaveCount(3);
      await expect(
        first.getByRole('button', { name: /remove charmander from favorites/i })
      ).toBeVisible();
      await expect(page).toHaveURL(/[?&]team=6(?:%2C|,)4(?:&|$)/i);
      // An intact shared URL can hide a failure to persist the roster locally.
      await page.evaluate(() => history.replaceState(null, '', '/'));
      await page.reload();
      await expect(cards.first()).toBeVisible();
      await expect(
        page.getByRole('button', { name: /remove charmander from favorites/i })
      ).toBeVisible();
      if (touch) {
        await activate(page.getByRole('banner').getByRole('button', { name: /^Team: 2\/6/ }));
        await activate(
          page.getByRole('dialog').getByRole('button', { name: /Open full team builder/i })
        );
        await expect(
          page.getByRole('button', { name: /^Done, close full team builder/i })
        ).toBeVisible();
      }
      const builder = page.getByRole('complementary', { name: 'Team builder' });
      const roster = builder.locator('article');
      await expect(roster).toHaveCount(2);
      await expect(roster.nth(0)).toContainText(/charizard/i);
      await expect(roster.nth(1)).toContainText(/charmander/i);
      await activate(builder.getByRole('button', { name: /export team/i }));
      const output = page
        .getByRole('dialog', { name: 'Export Team' })
        .locator('textarea[readonly]');
      await expect(output).toHaveValue('Charizard\n\nCharmander');
      const transfer = page.getByRole('group', { name: 'Team transfer' });
      const exportButton = transfer.getByRole('button', { name: 'Export' });
      const importButton = transfer.getByRole('button', { name: 'Import' });
      await expect(exportButton).toHaveAttribute('aria-pressed', 'true');
      await activate(importButton);
      await expect(importButton).toHaveAttribute('aria-pressed', 'true');
      await expect(exportButton).toHaveAttribute('aria-pressed', 'false');
      await activate(exportButton);
      await expect(output).toHaveValue('Charizard\n\nCharmander');
    });
  });
}

test('artwork cannot obscure the number and stat sorting shows the values being ranked', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockCatalogQuery(page);
  await page.goto('/');
  const first = page.getByRole('gridcell').first();
  await expect(first.getByTitle('Base stat total')).toContainText('360');
  await page.getByLabel('Sort by Stat', { exact: true }).selectOption('hp');
  await expect(first.getByTitle('Base hp')).toContainText('60');
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const mode of ['dark', 'light']) {
      if ((await page.locator('html.dark').count()) !== Number(mode === 'dark'))
        await page.keyboard.press('Shift+t');
      await expect(page.locator('html.dark')).toHaveCount(Number(mode === 'dark'));
      const number = first.locator('.dex-number');
      await expect(first.getByTitle('Base hp')).toBeVisible();
      await expect(number).toHaveCSS('background-color', 'rgb(255, 249, 230)');
      await expect(number).toHaveCSS('color', 'rgb(25, 47, 49)');
      await expectNoHorizontalOverflow(page);
    }
  }
});

test.describe('Narrow touch cards', () => {
  test.use({ hasTouch: true, isMobile: true });

  for (const width of [320, 360, 390]) {
    test(`action labels fit the same row at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 740 });
      await mockCatalogQuery(page);
      await page.goto('/?team=1,2,3,4,5');
      const rows = page.getByRole('gridcell').locator('.dex-actions');
      const checkRow = async (row: Locator, labels: string[]) => {
        await expect(row.locator('span')).toHaveText(labels);
        const buttons = row.locator('button');
        for (const button of await buttons.all()) {
          await expect(button.locator('span')).toBeVisible();
          await expect(button).toHaveCSS('height', '44px');
          expect(
            await button.evaluate((el) => {
              const box = el.getBoundingClientRect();
              const text = el.querySelector('span')!.getBoundingClientRect();
              return (
                box.width >= 44 &&
                text.left >= box.left &&
                text.right <= box.right &&
                text.top >= box.top &&
                text.bottom <= box.bottom
              );
            })
          ).toBe(true);
        }
      };

      await checkRow(rows.nth(5), ['Team', 'Compare']);
      await checkRow(rows.first(), ['Remove', 'Compare']);
      await rows.nth(5).getByText('Team').tap();
      for (let i = 0; i < 4; i++) {
        await rows.nth(i).getByText('Compare').tap();
      }
      await checkRow(rows.first(), ['Remove', 'Added']);
      await checkRow(rows.nth(6), ['Full', 'Full']);
      await expectNoHorizontalOverflow(page);
    });
  }
});

async function loadHome(page: Page) {
  await skipWalkthroughOnboarding(page);
  await page.goto('/');
  await expect(page.locator('[aria-label^="View details for"]').first()).toBeAttached({
    timeout: 20000,
  });
}

/** Opens the compact Filters disclosure when the current breakpoint has one. */
async function expandFilters(page: Page) {
  const toggle = page.locator('button[aria-label^="Filters"]:visible').first();
  if ((await toggle.count()) === 0) return;

  if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
    await toggle.click();
  }
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

async function expandAdvanced(page: Page) {
  const panel = page.locator('section[aria-label="Filters"]:visible').first();
  const advanced = panel.getByRole('button', { name: /Advanced \(Stats & Abilities\)/ });
  await expect(advanced).toHaveAttribute('aria-expanded', 'false');

  // Click without scrolling so the first-screen geometry stays meaningful.
  await advanced.evaluate((element) => (element as HTMLElement).click());
  await expect(advanced).toHaveAttribute('aria-expanded', 'true');
  await expect(panel.getByLabel('Ability')).toBeVisible();
}

async function expectNoHorizontalOverflow(page: Page) {
  const widths = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(widths.scrollWidth).toBeLessThanOrEqual(widths.clientWidth + 1);
}

async function expectTopWithinViewport(page: Page, locator: Locator) {
  const box = await locator.boundingBox();
  expect(box, 'element should have a layout box').not.toBeNull();
  if (!box) return;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeLessThan(page.viewportSize()?.height ?? 0);
}

/** Asserts that at least `minimum` px of the element's top is visible without scrolling. */
async function expectVisibleHeight(page: Page, locator: Locator, minimum = MIN_VISIBLE_HEIGHT) {
  const box = await locator.boundingBox();
  expect(box, 'element should have a layout box').not.toBeNull();
  if (!box) return;
  const viewportHeight = page.viewportSize()?.height ?? 0;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(viewportHeight - box.y).toBeGreaterThanOrEqual(minimum);
}

async function expectReadableCard(page: Page, card: Locator) {
  await expectVisibleHeight(page, card);
  const box = await card.boundingBox();
  expect(box, 'card should have a layout box').not.toBeNull();
  if (!box) return;
  expect(box.width).toBeGreaterThanOrEqual(MIN_READABLE_CARD_WIDTH);
}

/** The team shortcut must never cover the filter controls. */
async function expectTeamFabClearsFilters(page: Page, filterPanel: Locator) {
  const fab = page.locator('button[aria-label^="Team:"]:visible').first();
  if ((await fab.count()) === 0) return;

  const fabBox = await fab.boundingBox();
  const panelBox = await filterPanel.boundingBox();
  expect(fabBox).not.toBeNull();
  expect(panelBox).not.toBeNull();
  if (!fabBox || !panelBox) return;

  const overlaps =
    fabBox.x < panelBox.x + panelBox.width &&
    fabBox.x + fabBox.width > panelBox.x &&
    fabBox.y < panelBox.y + panelBox.height &&
    fabBox.y + fabBox.height > panelBox.y;
  expect(overlaps, 'team shortcut should not cover the filter panel').toBe(false);
}

test.describe('expanded filters keep results visible on tablet widths', () => {
  for (const size of [
    { width: 768, height: 700 },
    { width: 912, height: 700 },
    { width: 912, height: 626 },
    { width: 1000, height: 700 },
    { width: 1024, height: 700 },
    { width: 1024, height: 626 },
  ]) {
    test(`results stay in the first viewport at ${size.width}x${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      await mockCatalogQuery(page);
      await loadHome(page);

      await expandFilters(page);
      await expandAdvanced(page);

      const filterPanel = page.locator('section[aria-label="Filters"]:visible').first();
      await expect(filterPanel).toBeVisible();
      await expectVisibleHeight(page, filterPanel);

      await expectVisibleHeight(page, page.getByRole('region', { name: 'Pokemon results' }));
      await expectReadableCard(page, page.locator('[aria-label^="View details for"]').first());
      await expectTeamFabClearsFilters(page, filterPanel);
      await expectNoHorizontalOverflow(page);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
    });
  }
});

test.describe('failed data keeps the error visible on tablet widths', () => {
  for (const size of [
    { width: 912, height: 700 },
    { width: 912, height: 626 },
    { width: 1000, height: 700 },
    { width: 1024, height: 700 },
    { width: 1024, height: 626 },
  ]) {
    test(`error stays in the first viewport at ${size.width}x${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      await failCatalogQuery(page);
      await skipWalkthroughOnboarding(page);

      await page.goto('/');
      await expandFilters(page);

      const errorHeading = page.getByText('Oops! Something went wrong.');
      await expect(errorHeading).toBeVisible({ timeout: 25000 });
      await expect(errorHeading).toHaveCount(1);
      await expect(page.getByRole('alert')).toHaveCount(1);
      await expectVisibleHeight(page, errorHeading);
      await expectNoHorizontalOverflow(page);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
    });
  }
});

test('filters stay usable beside the results at 1024', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  await mockCatalogQuery(page);
  await loadHome(page);
  const actions = page.getByRole('gridcell').first().locator('.dex-actions button');
  await expect(actions).toHaveCount(2);
  for (const action of await actions.all()) {
    await expect(action.locator('span')).toBeVisible();
    expect((await action.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    expect(await action.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true
    );
  }

  const toggle = page.locator('button[aria-label^="Filters"]:visible').first();
  await expect(toggle).toHaveCount(1);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  const panelId = await toggle.getAttribute('aria-controls');
  expect(panelId).toBeTruthy();

  await expandFilters(page);
  await expandAdvanced(page);

  const panel = page.locator(`#${panelId}`);
  await expect(panel).toBeVisible();
  await expect(panel).toHaveAttribute('aria-label', 'Filters');
  await expect(panel.getByLabel('Select generation')).toBeAttached();

  const results = page.getByRole('region', { name: 'Pokemon results' });
  const panelBox = await panel.boundingBox();
  const resultsBox = await results.boundingBox();
  expect(panelBox).not.toBeNull();
  expect(resultsBox).not.toBeNull();
  if (!panelBox || !resultsBox) return;
  expect(panelBox.width).toBeGreaterThanOrEqual(240);
  expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(resultsBox.x);
  const panelWidths = await panel.evaluate((element) => ({
    scrollWidth: element.scrollWidth,
    clientWidth: element.clientWidth,
  }));
  expect(panelWidths.scrollWidth).toBeLessThanOrEqual(panelWidths.clientWidth + 1);

  const fire = panel.getByRole('button', { name: /^fire$/i });
  await expect(fire).toHaveAttribute('aria-pressed', 'false');
  // Click without scrolling so the layout assertions remain at scrollY 0.
  await fire.evaluate((element) => (element as HTMLElement).click());
  await expect(fire).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel(/View details for charmander/i)).toBeVisible();
  await expect(page.getByLabel(/View details for bulbasaur/i)).toHaveCount(0);

  await expectVisibleHeight(page, results);
  await expectReadableCard(page, page.locator('[aria-label^="View details for"]').first());
  await expect(page.locator('button[aria-label^="Team:"]:visible')).toHaveCount(0);
  await expect(page.locator('aside[aria-label="Team builder"]')).toBeVisible();
  await expectNoHorizontalOverflow(page);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  await testInfo.attach('filters-layout-1024x700', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });
});

for (const width of [320, 390, 1024, 1440]) {
  test(`pagination modes fit and switch by keyboard at ${width}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    const pokemon = Array.from({ length: 1025 }, (_, i) =>
      makePokemon(i + 1, `pokemon-${i + 1}`, ['grass'])
    );
    await stubCatalogQuery(page, 200, JSON.stringify({ data: { pokemon } }));
    await page.addInitScript(
      (ids) => {
        localStorage.setItem('pokedex_favorites', JSON.stringify(ids));
      },
      pokemon.map(({ id }) => id)
    );
    await loadHome(page);
    const toolbar = page.locator('.guide-toolbar');
    const favorites = toolbar.getByRole('button', { name: /^Favorites 1025 / });
    const modes = toolbar.getByRole('group', { name: 'Pagination Mode' });
    const scroll = modes.getByRole('button', { name: 'Scroll', exact: true });
    const pages = modes.getByRole('button', { name: 'Pages', exact: true });
    const next = page.getByRole('button', { name: 'Next Page' });
    await expect(toolbar.getByRole('status')).toContainText('1,025');
    await expect(scroll).toHaveText('Scroll');
    await expect(pages).toHaveText('Pages');
    await expect(scroll).toHaveAttribute('aria-pressed', 'true');
    await expect(pages).toHaveAttribute('aria-pressed', 'false');
    await page.evaluate(() => document.fonts.ready);

    async function checkToolbar(mode: string) {
      await expectNoHorizontalOverflow(page);
      const controls = toolbar.locator('.guide-summary > *, .guide-views button');
      const boxes = await controls.evaluateAll((elements) =>
        elements.map((element) => {
          const { left, right, top, bottom, height } = element.getBoundingClientRect();
          return { left, right, top, bottom, height };
        })
      );
      expect(boxes).toHaveLength(7);
      const [, , favoriteButton] = boxes;
      for (const [index, box] of boxes.entries()) {
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(width);
        if (index >= 2) {
          expect(box.height).toBeGreaterThanOrEqual(34);
          expect(Math.abs(box.top - favoriteButton.top)).toBeLessThanOrEqual(3);
        }
        for (const other of boxes.slice(index + 1)) {
          expect(box.right <= other.left || box.bottom <= other.top).toBe(true);
        }
      }
      await testInfo.attach(`${mode}-${width}`, {
        body: await toolbar.screenshot(),
        contentType: 'image/png',
      });
    }
    await checkToolbar('Scroll');
    await favorites.click();
    await expect(toolbar.getByRole('heading')).toHaveText('Favorites');
    await scroll.focus();
    await page.keyboard.press('Tab');
    await expect(pages).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(pages).toHaveAttribute('aria-pressed', 'true');
    await expect(scroll).toHaveAttribute('aria-pressed', 'false');
    await expect(next).toBeEnabled();
    await checkToolbar('Pages');
    await next.click();
    await expect(page.getByText(/^Page 2 of /)).toBeVisible();
    await scroll.press('Space');
    await expect(scroll).toHaveAttribute('aria-pressed', 'true');
    await expect(pages).toHaveAttribute('aria-pressed', 'false');
    await expect(next).toHaveCount(0);
  });
}

test('desktop layout at 1440 still stacks filters above results', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockCatalogQuery(page);
  await loadHome(page);

  await expect(page.locator('button[aria-label^="Filters"]:visible')).toHaveCount(0);
  const filterPanel = page.locator('section[aria-label="Filters"]:visible').first();
  await expect(filterPanel).toBeVisible();

  const filterBox = await filterPanel.boundingBox();
  const resultsBox = await page.getByRole('region', { name: 'Pokemon results' }).boundingBox();
  expect(filterBox).not.toBeNull();
  expect(resultsBox).not.toBeNull();
  if (!filterBox || !resultsBox) return;
  expect(resultsBox.y).toBeGreaterThanOrEqual(filterBox.y + filterBox.height);
  await expectTopWithinViewport(page, page.locator('[aria-label^="View details for"]').first());
  const grid = page.getByRole('grid', { name: 'Pokemon list' });
  await expect(grid).toHaveAttribute('aria-rowcount', '257');
  const rows = grid.locator('[role="row"]:is([aria-rowindex="1"], [aria-rowindex="2"])');
  await expect(rows).toHaveCount(2);
  for (const row of await rows.all()) {
    await expect(row.getByRole('gridcell')).toHaveCount(4);
    await expect(row).toBeInViewport({ ratio: 1 });
  }
  await page.getByRole('button', { name: 'Show favorites only' }).focus();
  for (const name of ['Scroll', 'Pages', 'Grid View', 'List View', 'Number (Pokedex #)']) {
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name, exact: true })).toBeFocused();
  }
  await expectNoHorizontalOverflow(page);
  await testInfo.attach('filters-layout-1440x900', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });
});

test('mobile disclosure at 390 keeps its existing stacked behavior', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockCatalogQuery(page);
  await loadHome(page);

  const toggle = page.locator('button[aria-label^="Filters"]:visible').first();
  await expect(toggle).toHaveCount(1);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expectVisibleHeight(page, page.locator('[aria-label^="View details for"]').first());

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');

  const filterPanel = page.locator('section[aria-label="Filters"]:visible').first();
  await expect(filterPanel).toBeVisible();
  const filterBox = await filterPanel.boundingBox();
  const resultsBox = await page.getByRole('region', { name: 'Pokemon results' }).boundingBox();
  expect(filterBox).not.toBeNull();
  expect(resultsBox).not.toBeNull();
  if (!filterBox || !resultsBox) return;
  expect(resultsBox.y).toBeGreaterThanOrEqual(filterBox.y + filterBox.height);
  await expectNoHorizontalOverflow(page);
  await testInfo.attach('filters-layout-390x844', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });
});
