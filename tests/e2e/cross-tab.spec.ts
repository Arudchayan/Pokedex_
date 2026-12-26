import { expect, test, type Page } from './fixtures';
import LZString from 'lz-string';
import { readFile } from 'node:fs/promises';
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

async function prepareRestore(page: Page, pokemon: typeof original | null) {
  await page.getByRole('button', { name: 'Tools', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Data Management' }).click();
  await page.getByPlaceholder('Paste JSON here...').fill(
    JSON.stringify({
      version: '1.0',
      timestamp: new Date().toISOString(),
      theme: 'dark',
      team: pokemon ? [pokemon] : [],
      favorites: pokemon ? [pokemon.id] : [],
      savedTeams: pokemon
        ? [{ id: pokemon.name, name: pokemon.name, team: [pokemon], updatedAt: 123 }]
        : [],
    })
  );
  await page.getByRole('button', { name: 'Restore Backup' }).click();
}

async function restore(page: Page, pokemon: typeof original | null) {
  await prepareRestore(page, pokemon);
  await page.getByRole('button', { name: 'Confirm Restore' }).click();
  await expect(page.getByPlaceholder('Paste JSON here...')).toHaveValue('');
  await page.keyboard.press('Escape');
}

test.beforeEach(async ({ page, context }) => {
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
});

test('protects unreadable teams through reload, download and deliberate repair', async ({
  page,
}) => {
  const raw = await page.evaluate(() =>
    navigator.locks.request('pokedex-storage', () => {
      const record = JSON.parse(localStorage.getItem('pokedex-storage')!);
      record.state.savedTeams = Array.from({ length: 50 }, (_, i) => ({
        ...record.state.savedTeams[0],
        id: String(i),
        name: `Team ${i}`,
      }));
      const broken = JSON.stringify(record) + '!';
      localStorage.setItem('pokedex-storage', broken);
      return broken;
    })
  );
  for (let i = 0; i < 2; i++) {
    await page.reload();
    await expect(page.getByRole('alert')).toContainText('Saving is paused');
    expect(await page.evaluate(() => localStorage.getItem('pokedex-storage'))).toBe(raw);
  }
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download original data' }).click();
  expect(await readFile(await (await download).path(), 'utf8')).toBe(raw);
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('button', { name: 'Reset to defaults' }).click();
  expect(await page.evaluate(() => localStorage.getItem('pokedex-storage'))).toBe(raw);
  await page.getByRole('button', { name: /Repair by removing/ }).click();
  await expect(page.getByRole('button', { name: 'Tools', exact: true })).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        Object.entries(localStorage).find(([key]) =>
          key.startsWith('pokedex-storage:recovery:')
        )?.[1]
    )
  ).toBe(raw);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Tools', exact: true })).toBeVisible();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('pokedex-storage')!).state.savedTeams)
  ).toHaveLength(50);
});

test('blocked storage reads leave the catalog available with a saving warning', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key) {
      if (key === 'pokedex-storage') throw new DOMException('Blocked', 'SecurityError');
      return get.call(this, key);
    };
  });
  await page.reload();
  await expect(page.getByText(/Browser saving unavailable/)).toBeVisible();
  await page.getByRole('button', { name: 'Tools', exact: true }).click();
  await expect(page.getByRole('menuitem', { name: 'Data Management' })).toBeVisible();
});

test('a browser without Web Locks keeps the backup draft and existing data', async ({ page }) => {
  await page.evaluate(() => navigator.locks.request('pokedex-storage', () => {}));
  const before = await page.evaluate(() => localStorage.getItem('pokedex-storage'));
  await page.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }));
  await page.reload();
  await expect(page.getByText(/Browser saving unavailable/)).toBeVisible();
  await prepareRestore(page, restored);
  const json = page.getByPlaceholder('Paste JSON here...');
  const backup = await json.inputValue();
  await page.getByRole('button', { name: 'Confirm Restore' }).click();
  await expect(page.getByText(/could not save the backup/i)).toBeVisible();
  await expect(json).toHaveValue(backup);
  expect(await page.evaluate(() => localStorage.getItem('pokedex-storage'))).toBe(before);
});

async function holdWrites(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((ready) => {
        void navigator.locks.request(
          'pokedex-storage',
          () =>
            new Promise<void>((release) => {
              window.addEventListener('release-test-lock', () => release(), { once: true });
              ready();
            })
        );
      })
  );
  return {
    pending: () =>
      page.evaluate(
        async () =>
          (await navigator.locks.query()).pending?.filter((lock) => lock.name === 'pokedex-storage')
            .length
      ),
    release: () => page.evaluate(() => window.dispatchEvent(new Event('release-test-lock'))),
  };
}

test('reload warns while a team edit waits for the lock and stops after commit', async ({
  page,
}) => {
  const { pending, release } = await holdWrites(page);
  await page
    .locator('[data-poke-id="2"]')
    .getByRole('button', { name: 'Add to team', exact: true })
    .click();
  await expect.poll(pending).toBeGreaterThan(0);
  const dialog = page.waitForEvent('dialog');
  const reload = page.evaluate(() => location.reload());
  const warning = await dialog;
  expect(warning.type()).toBe('beforeunload');
  await warning.dismiss();
  await reload;
  await release();
  await expect
    .poll(() =>
      page.evaluate(() => JSON.parse(localStorage.getItem('pokedex-storage')!).state.team)
    )
    .toEqual([1, 2]);
  await expect
    .poll(() =>
      page.evaluate(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true })))
    )
    .toBe(true);
  await page.reload();
  await expect(page.getByLabel('Team builder', { exact: true })).toContainText(/ivysaur/i);
});

for (const query of [
  'team=2',
  `team_data=${encodeURIComponent(LZString.compressToEncodedURIComponent('[{"id":2,"i":"Berry"}]'))}`,
]) {
  test(`a competing restore preserves an accepted ${query.split('=')[0]} link until retry`, async ({
    page,
    context,
  }) => {
    await prepareRestore(page, null);
    const { pending, release } = await holdWrites(page);
    await page.getByRole('button', { name: 'Confirm Restore' }).click();
    await expect.poll(pending).toBe(1);
    const other = await context.newPage();
    other.once('dialog', (dialog) => dialog.accept());
    const path = `/?${query}&extra=x#test`;
    await other.goto(path);
    await expect(other.getByLabel('Team builder', { exact: true })).toContainText(/ivysaur/i);
    await expect.poll(pending).toBeGreaterThan(1);
    expect(other.url().endsWith(path)).toBe(true);
    await release();
    const reload = other.getByRole('button', { name: 'Reload latest data' });
    await expect(reload).toBeVisible();
    expect(other.url().endsWith(path)).toBe(true);
    await other.evaluate(() => navigator.locks.request('pokedex-storage', () => {}));
    await expect(other.getByText(/reloading will discard unsaved changes/i)).toBeVisible();
    const discard = other.waitForEvent('dialog');
    const cancelled = reload.click();
    const warning = await discard;
    expect(warning.type()).toBe('confirm');
    expect(warning.message()).toMatch(/discard unsaved changes/i);
    await warning.dismiss();
    await cancelled;
    await expect(other.getByLabel('Team builder', { exact: true })).toContainText(/ivysaur/i);
    expect(
      await other.evaluate(() =>
        window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
      )
    ).toBe(false);
    const prompts: string[] = [];
    other.on('dialog', async (dialog) => {
      prompts.push(dialog.type());
      await dialog.accept();
    });
    await reload.click();
    await expect
      .poll(() =>
        other.evaluate(() => JSON.parse(localStorage.getItem('pokedex-storage')!).state.team)
      )
      .toEqual([2]);
    expect(prompts).toEqual(['confirm', 'confirm']);
    await expect(other).not.toHaveURL(/team_data=/);
    if (query.startsWith('team_data')) {
      expect(
        await other.evaluate(
          () =>
            JSON.parse(localStorage.getItem('pokedex-storage')!).state.teamCustomizations[2]
              .selectedItem
        )
      ).toBe('Berry');
    }
  });
}

for (const first of ['save', 'restore']) {
  test(`overlapping save and restore: ${first} commits, the other draft survives`, async ({
    page,
    context,
  }) => {
    await page.evaluate(() => navigator.locks.request('pokedex-storage', () => {}));
    const other = await context.newPage();
    await other.goto('/');
    await prepareRestore(page, restored);
    await other.getByRole('button', { name: 'Tools', exact: true }).click();
    await other.getByRole('menuitem', { name: 'Data Management' }).click();
    const draft = other.getByLabel('Paste Showdown Text');
    await draft.fill('Ivysaur @ Berry');
    const save = other.getByRole('button', { name: 'Save to My Teams' });
    await expect(save).toBeEnabled();
    const confirm = page.getByRole('button', { name: 'Confirm Restore' });
    const json = page.getByPlaceholder('Paste JSON here...');
    const backup = await json.inputValue();
    const before = await page.evaluate(() => localStorage.getItem('pokedex-storage'));
    const { pending, release } = await holdWrites(page);
    await (first === 'save' ? save : confirm).click();
    await expect.poll(pending).toBe(1);
    await (first === 'save' ? confirm : save).click();
    await expect.poll(pending).toBe(2);
    await expect(draft).toHaveValue('Ivysaur @ Berry');
    await expect(json).toHaveValue(backup);
    expect(await page.evaluate(() => localStorage.getItem('pokedex-storage'))).toBe(before);
    await release();
    const saved = first === 'save';
    await expect(
      (saved ? page : other).getByRole('button', { name: 'Reload latest data' })
    ).toBeVisible();
    await expect(draft).toHaveValue(saved ? '' : 'Ivysaur @ Berry');
    await expect(json).toHaveValue(saved ? backup : '');
    expect(
      await page.evaluate(() => JSON.parse(localStorage.getItem('pokedex-storage')!).state)
    ).toMatchObject(
      saved
        ? { team: [1], savedTeams: [{ name: 'Imported Team' }, { id: 'bulbasaur' }] }
        : { team: [2], savedTeams: [{ id: 'ivysaur' }] }
    );
  });
}

test('a second tab cannot undo a restore by searching or editing its previous roster', async ({
  page,
  context,
}) => {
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

test.describe('mobile storage conflict', () => {
  test.use({ hasTouch: true });

  test('keeps header controls and reload reachable at 320px', async ({ page, context }) => {
    const other = await context.newPage();
    await other.setViewportSize({ width: 320, height: 568 });
    await other.goto('/');
    const gif = other.getByRole('button', { name: /Animated Pokémon sprites/ });
    const team = other.getByRole('banner').getByRole('button', { name: /Team: 1\/6/ });
    const search = other.locator('#main-search');
    const menu = other.getByRole('button', { name: 'Open navigation menu' });
    await gif.focus();
    await restore(page, restored);
    const reload = other.getByRole('button', { name: 'Reload latest data' });
    await expect(other.getByRole('alert').filter({ has: reload })).toBeInViewport();
    await expect(gif).toBeFocused();
    for (const control of [gif, team, search, menu, reload]) {
      await expect(control).toBeInViewport({ ratio: 1 });
      expect(
        await control.evaluate((el) => {
          const { x, y, width, height } = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(x + width / 2, y + height / 2));
        })
      ).toBe(true);
    }
    await other.keyboard.press('Space');
    await expect(gif).toHaveAttribute('aria-pressed', 'false');
    await other.keyboard.press('Tab');
    await expect(team).toBeFocused();
    await other.keyboard.press('Tab');
    await expect(menu).toBeFocused();
    await gif.tap();
    await expect(gif).toHaveAttribute('aria-pressed', 'true');
    await search.tap();
    await expect(search).toBeFocused();
    await menu.tap();
    await expect(other.getByRole('dialog')).toBeVisible();
    await other.keyboard.press('Escape');
    await expect(menu).toBeFocused();
    await other.evaluate(() =>
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' })
    );
    await expect.poll(() => other.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    const review = other.getByRole('button', { name: 'Saving paused' });
    await expect(review).toBeInViewport({ ratio: 1 });
    await review.tap();
    await expect(reload).toBeFocused();
    await expect(reload).toBeInViewport({ ratio: 1 });
    await reload.tap();
    await expect(reload).toHaveCount(0);
    await expect(search).toBeVisible();
  });
});

for (const [field, value] of [
  ['Paste Showdown Text', 'Ivysaur @ Berry'],
  ['Team Name', 'Rain squad'],
  ['New team name', 'Garden'],
  ['Backup JSON', '{"version":"1.0"}'],
]) {
  test(`reload after another tab restores asks before discarding ${field}`, async ({
    page,
    context,
  }) => {
    const other = await context.newPage();
    await other.goto('/');
    const builder = other.getByLabel('Team builder', { exact: true });
    await expect(builder).toContainText(/bulbasaur/i);
    if (field === 'New team name') {
      await builder.getByRole('button', { name: 'Save or load a team' }).click();
    } else {
      await other.getByRole('button', { name: 'Tools', exact: true }).click();
      await other.getByRole('menuitem', { name: 'Data Management' }).click();
    }
    const input =
      field === 'Backup JSON'
        ? other.getByPlaceholder('Paste JSON here...')
        : other.getByLabel(field, { exact: true });
    await input.fill(value);
    await restore(page, restored);
    const reload = other.getByRole('button', { name: 'Reload latest data' });
    await expect(other.getByText('Reload latest data', { exact: true })).toHaveCount(1);
    const prompts: string[] = [];
    other.on('dialog', async (dialog) => {
      prompts.push(`${dialog.type()}: ${dialog.message()}`);
      if (prompts.length === 1) await dialog.dismiss();
      else await dialog.accept();
    });
    await other.getByRole('dialog').getByRole('button', { name: 'Reload latest data' }).click();
    await expect(input).toHaveValue(value);
    expect(prompts).toEqual([expect.stringMatching(/^confirm: Discard .*draft/i)]);
    // Page-scoped drafts must still be protected after the dialog unmounts.
    if (field !== 'Backup JSON') {
      await other.keyboard.press('Escape');
      await expect(input).toHaveCount(0);
    }
    await reload.click();
    await expect(builder).toContainText(/ivysaur/i);
    await expect(reload).toHaveCount(0);
    expect(prompts).toHaveLength(2);
    expect(prompts[1]).toBe(prompts[0]);
  });
}

test('a restore during Showdown confirmation keeps the draft open and the restored roster intact', async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  await other.goto('/');
  const builder = other.getByLabel('Team builder', { exact: true });
  await expect(builder).toContainText(/bulbasaur/i);
  await builder.getByRole('button', { name: 'Export team' }).click();
  await other.getByRole('button', { name: 'Import', exact: true }).click();
  const input = other.getByRole('textbox', { name: 'Showdown team to import' });
  await input.fill('Ivysaur @ Berry');
  const pending = other.waitForEvent('dialog');
  const clicked = other.getByRole('button', { name: 'Import Team' }).click();
  const dialog = await pending;
  await restore(page, restored);
  await dialog.accept();
  await clicked;
  await expect(input).toHaveAccessibleDescription(/another tab changed/i);
  await expect(input).toHaveValue('Ivysaur @ Berry');
  await expect(other.getByText(/successfully imported/i)).toHaveCount(0);
  const reload = other.getByRole('button', { name: 'Reload latest data' });
  await expect(other.getByRole('alert').filter({ has: reload })).toContainText(
    /reloading will discard any drafts/i
  );
  for (const choice of ['dismiss', 'accept'] as const) {
    const prompt = other.waitForEvent('dialog');
    const click = reload.click();
    const warning = await prompt;
    expect(warning.type()).toBe('confirm');
    expect(warning.message()).toMatch(/discard.*Showdown draft/i);
    await warning[choice]();
    await click;
    if (choice === 'dismiss') {
      await expect(input).toHaveValue('Ivysaur @ Berry');
      await expect(reload).toBeVisible();
    }
  }
  await expect(builder).toContainText(/ivysaur/i);
  await expect(input).toHaveCount(0);
  await expect(reload).toHaveCount(0);
  expect(
    await other.evaluate(() => JSON.parse(localStorage.getItem('pokedex-storage')!).state)
  ).toMatchObject({
    team: [2],
    favorites: [2],
    teamCustomizations: { 2: { selectedItem: 'Leftovers' } },
  });
});

for (const action of ['clear storage', 'restore an empty team']) {
  test(`reload drops the stale team URL after another tab chooses to ${action}`, async ({
    page,
    context,
  }) => {
    const other = await context.newPage();
    await skipWalkthroughOnboarding(other);
    await other.goto('/?team=1');
    const builder = other.getByLabel('Team builder', { exact: true });
    await expect(builder).toContainText(/bulbasaur/i);
    if (action === 'clear storage') await page.evaluate(() => localStorage.clear());
    else await restore(page, null);
    const reload = other.getByRole('button', { name: 'Reload latest data' });
    await expect(reload).toBeVisible();
    await other.locator('#main-search').fill('ivysaur');
    await other
      .locator('[data-poke-id="2"]')
      .getByRole('button', { name: 'Add to team', exact: true })
      .click();
    if (action === 'clear storage')
      expect(await other.evaluate(() => localStorage.getItem('pokedex-storage'))).toBeNull();
    expect(new URL(other.url()).searchParams.has('team')).toBe(false);
    await reload.click();
    await expect(other.locator('[data-poke-id="2"]')).toBeVisible();
    await expect(builder).toContainText('0/6');
    expect(
      await other.evaluate(
        () => JSON.parse(localStorage.getItem('pokedex-storage') ?? 'null')?.state.team ?? []
      )
    ).toEqual([]);
  });
}

for (const choice of ['accept', 'dismiss'] as const) {
  test(`a pending link survives a conflicting restore on ${choice} and asks again after reload`, async ({
    page,
    context,
  }) => {
    const other = await context.newPage();
    const pending = other.waitForEvent('dialog');
    const path = '/?team=2&extra=x#pending';
    const loaded = other.goto(path);
    const dialog = await pending;
    await restore(page, null);
    const readRecord = () => page.evaluate(() => localStorage.getItem('pokedex-storage'));
    const snapshot = await readRecord();
    expect(JSON.parse(snapshot!).state).toMatchObject({ team: [], favorites: [], savedTeams: [] });
    await dialog[choice]();
    await loaded;
    const reload = other.getByRole('button', { name: 'Reload latest data' });
    await expect(reload).toBeVisible();
    await expect(other).toHaveURL(path);
    expect(await readRecord()).toBe(snapshot);

    await other.getByRole('button', { name: /view details for bulbasaur/i }).click();
    const detail = other.getByRole('dialog', { name: /bulbasaur/i });
    await expect(detail).toBeVisible();
    await expect(other).toHaveURL('/?team=2&extra=x&pokemon=1#pending');
    await detail.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(detail).toBeHidden();
    await expect(other).toHaveURL(path);
    expect(await readRecord()).toBe(snapshot);

    const next = other.waitForEvent('dialog');
    const clicked = reload.click();
    const retry = await next;
    expect(retry.type()).toBe('confirm');
    expect(retry.message()).toBe('Load the linked team into your empty roster?');
    expect(await readRecord()).toBe(snapshot);
    await retry.dismiss();
    await clicked;
    await expect(other.getByLabel('Team builder', { exact: true })).toContainText('0/6');
    await expect(other).toHaveURL('/?extra=x#pending');
    expect(await readRecord()).toBe(snapshot);
  });
}
