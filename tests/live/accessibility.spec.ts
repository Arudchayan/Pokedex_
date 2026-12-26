import { expect, test, type Locator, type Page } from '@playwright/test';
import axe from 'axe-core';

// Inject the scanner from the test runner. The production app ships no axe code.
async function scan(page: Page, state: string) {
  await test.step(`Check ${state}`, async () => {
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    ).toBeLessThanOrEqual(0);
    const results = await page.evaluate(async () => {
      await document.fonts.ready;
      const engine = (window as Window & { axe?: typeof axe }).axe;
      if (!engine) throw new Error('The accessibility scanner was not loaded.');
      const { violations, incomplete, passes } = await engine.run({
        runOnly: {
          type: 'tag',
          values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
        },
      });
      return {
        violations,
        review: incomplete.map(({ id, nodes }) => ({ id, targets: nodes.map((n) => n.target) })),
        passedRules: passes.length,
      };
    });
    await test.info().attach(state, {
      contentType: 'application/json',
      body: JSON.stringify(results, null, 2),
    });
    expect(results.passedRules).toBeGreaterThan(0);
    expect.soft(results.violations, state).toEqual([]);
  });
}

async function expectLabelsToFit(labels: Locator) {
  await expect(labels.first()).toBeVisible();
  const clipped = await labels.evaluateAll((elements) =>
    elements
      .filter((el) => el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight)
      .map((el) => el.textContent)
  );
  expect(clipped).toEqual([]);
}

const phone = { width: 320, height: 568 };

for (const theme of ['dark', 'light']) {
  async function openGuide(page: Page) {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('gridcell').first()).toContainText(/bulbasaur/i);
    if (theme === 'light') await page.keyboard.press('Shift+t');
    await expect(page.locator('html.dark')).toHaveCount(theme === 'dark' ? 1 : 0);
    await page.evaluate(axe.source);
  }

  test(`first-visit sprites and pause controls in ${theme} mode`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'connection', {
        value: Object.assign(new EventTarget(), { effectiveType: '4g', saveData: false }),
      });
    });
    await openGuide(page);
    const walkers = page.locator('img[src*="/media/"][src$="_8fps.gif"]');
    await expect(walkers).toHaveCount(3);
    const roster = await walkers.evaluateAll(async (images) => {
      const sprites = images as HTMLImageElement[];
      await Promise.all(sprites.map((sprite) => sprite.decode()));
      return sprites.map((sprite) => sprite.alt);
    });
    expect(new Set(roster).size).toBe(3);
    for (const walker of await walkers.all()) {
      await expect(walker).toBeVisible();
      await expect(walker).toHaveCSS('pointer-events', 'none');
    }
    const card = page.locator('[data-poke-id="1"]');
    await expect(card.locator('.dex-art img')).toHaveAttribute('src', /showdown\/1\.gif$/);
    await scan(page, 'animated catalog and three walkers');
    await page.setViewportSize(phone);
    await scan(page, 'animated catalog at 320px');
    await card.getByRole('button', { name: /view details/i }).press('Enter');
    const dialog = page.getByRole('dialog');
    const toggle = dialog.getByRole('button', { name: /animated pokémon sprites/i });
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await scan(page, 'animated profile at 320px');
    await toggle.press('Space');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(dialog.locator('.species-plate img')).toHaveAttribute('src', /artwork\/1\.png$/);
    await scan(page, 'paused profile at 320px');
    await page.keyboard.press('Escape');
    await expect(card.locator('.dex-art img')).toHaveAttribute('src', /v1\/1\.webp$/);
    await expect(walkers).toHaveCount(3);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(walkers).toHaveCount(0);
  });

  test(`catalog and team accessibility in ${theme} mode`, async ({ page }) => {
    await openGuide(page);
    const card = page.getByRole('gridcell').first();
    await scan(page, 'desktop catalog');

    const team = page.getByRole('complementary', { name: /team builder/i });
    await card.getByRole('button', { name: /add to team/i }).click();
    await team.getByRole('button', { name: /export team/i }).click();
    await expect(page.getByLabel('Showdown team to export')).toHaveValue(/bulbasaur/i);
    await scan(page, 'export');
    await page.getByRole('button', { name: 'Import', exact: true }).click();
    const field = page.getByLabel('Showdown team to import');
    await expect(field).toBeEditable();
    await scan(page, 'import');
    await field.fill('Missing species');
    await page.getByRole('button', { name: 'Import Team', exact: true }).click();
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await scan(page, 'import error');
    await page.keyboard.press('Escape');
    await expect(field).toBeHidden();

    await team.getByRole('button', { name: /edit bulbasaur/i }).click();
    await expect(page.getByLabel('Held Item', { exact: true })).toBeVisible();
    await scan(page, 'move editor');
    await page.getByRole('tab', { name: /Stats & EVs/ }).click();
    await expect(page.getByLabel('Level', { exact: true })).toBeVisible();
    await scan(page, 'stats editor');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.setViewportSize({ width: 390, height: 844 });
    const shortcut = page.getByRole('banner').getByRole('button', { name: /Team: 1\/6/ });
    await expect(shortcut).toBeVisible();
    await scan(page, 'mobile catalog');
    await card.getByRole('button', { name: /view details for bulbasaur/i }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: /bulbasaur/i }).first()).toBeVisible();
    await scan(page, 'mobile detail');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await shortcut.click();
    const expand = dialog.getByRole('button', { name: /open full team builder/i });
    await expect(expand).toBeVisible();
    await scan(page, 'team sheet');
    await expand.click();
    await expect(team).toBeVisible();
    await scan(page, 'full team builder');
  });

  test(`long names, stats and form choices in ${theme} mode`, async ({ page }) => {
    await page.setViewportSize(phone);
    await openGuide(page);
    const dialog = page.getByRole('dialog');
    const search = page.locator('#main-search');
    await search.fill('#0740');
    await page.getByRole('button', { name: /view details for crabominable/i }).click();
    const attack = dialog.locator('.species-stats').getByText('132', { exact: true });
    await expectLabelsToFit(attack);
    expect(
      await attack.evaluate((el) => el.clientHeight <= parseFloat(getComputedStyle(el).lineHeight))
    ).toBe(true);
    await scan(page, 'three-digit stats');
    await dialog.getByRole('button', { name: /type defenses/i }).scrollIntoViewIfNeeded();
    await expect(dialog.locator('.species-defenses')).toContainText(/2× Weak to.*fire/i);
    await scan(page, 'type defenses');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    await search.fill('#0774');
    await page.getByRole('button', { name: /view details for minior/i }).click();
    const forms = dialog.getByRole('button', { name: /forms & variants/i });
    await forms.click();
    const choices = dialog.locator('.species-forms button');
    await expect(choices).toHaveCount(14);
    await expectLabelsToFit(choices);
    await expectLabelsToFit(choices.locator('span'));
    await scan(page, 'meteor and core forms');
    const violet = dialog.getByRole('button', { name: /^violet$/i });
    await violet.click();
    await expect(violet).toHaveAttribute('aria-pressed', 'true');
    await expect(dialog.getByRole('heading', { name: /minior-violet/i })).toBeVisible();
    await scan(page, 'selected core form');
    await page.setViewportSize({ width: 768, height: 900 });
    await expectLabelsToFit(choices);
    await scan(page, 'tablet variants');
  });

  test(`full roster, analysis, library and card in ${theme} mode`, async ({ page }) => {
    const desktop = { width: 1024, height: 700 };
    await page.setViewportSize(desktop);
    await openGuide(page);
    const team = page.getByRole('complementary', { name: 'Team builder' });
    const dialog = page.getByRole('dialog');
    await team.getByRole('button', { name: 'Export team' }).click();
    await dialog.getByRole('button', { name: 'Import', exact: true }).click();
    await page
      .getByLabel('Showdown team to import')
      .fill(
        [
          'Bulbasaur\n- Tackle',
          'Ivysaur',
          'Venusaur',
          'Charmander\n- Ember\n- Flamethrower',
          'Charmeleon',
          'Charizard',
        ].join('\n\n')
      );
    await dialog.getByRole('button', { name: 'Import Team', exact: true }).click();
    await expect(team.getByRole('article')).toHaveCount(6);
    await team.getByRole('button', { name: 'Show Details' }).click();
    await expect(team.getByText('Average Base Stats')).toBeVisible();
    const grid = team.getByRole('region', { name: 'Coverage Analysis' });
    const row = (type: RegExp) => grid.getByRole('row').filter({ hasText: type });
    await expect(row(/^rock/i).getByRole('cell').nth(5)).toHaveAccessibleName('4× damage');
    await expect(grid.getByRole('rowheader')).toHaveCount(18);
    expect(await grid.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await scan(page, 'six-member defensive analysis');
    await grid.getByRole('button', { name: 'Offensive' }).press('Space');
    await expect(grid.getByText('Type estimate', { exact: true })).toHaveCount(4);
    // Tackle replaces the Grass estimate for Bulbasaur. Both Fire moves count as one teammate.
    await expect(
      row(/^water/i)
        .getByRole('cell')
        .first()
    ).toHaveAccessibleName('No super-effective attack');
    await expect(
      row(/^water/i)
        .getByRole('cell')
        .last()
    ).toHaveText('2');
    await expect(
      row(/^steel/i)
        .getByRole('cell')
        .last()
    ).toHaveText('3');
    await expect(team.getByRole('heading', { name: 'Selected move coverage' })).toBeVisible();
    await expect(
      team.getByText(
        'Counts show how many selected moves are super effective against each single type. Teammates without moves are excluded here.',
        { exact: false }
      )
    ).toBeVisible();
    await expect(grid.getByRole('button', { name: /^Edit moves for /i })).toHaveCount(6);
    await scan(page, 'selected moves and type estimates');
    await team.getByRole('button', { name: 'Hide Details' }).click();

    await team.getByRole('button', { name: 'Save or load a team' }).click();
    await page.setViewportSize(phone);
    const name = 'Amphibious field squad (North)';
    await dialog.getByLabel('New team name').fill(name);
    await scan(page, 'empty library with draft');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    const saved = dialog.getByRole('article', { name });
    await expect(saved.getByRole('img')).toHaveCount(6);
    await expectLabelsToFit(saved);
    await scan(page, 'saved roster');
    await saved.getByRole('button', { name: 'Delete team' }).click();
    await expect(
      saved.getByRole('button', { name: 'Confirm deletion' })
    ).toHaveAccessibleDescription(name);
    await scan(page, 'confirm deletion');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    await page.setViewportSize(desktop);
    await team.getByRole('button', { name: 'Show trainer card' }).click();
    await dialog.getByLabel('Trainer Name').fill('Field Scout');
    const card = dialog.getByRole('img', { name: /Field Scout.*6 of 6.*bulbasaur.*charizard/i });
    await expect(card).toBeVisible();
    await scan(page, 'landscape trainer card');
    await page.setViewportSize(phone);
    await expect(card).toHaveJSProperty('width', 672);
    await expect(card).toHaveJSProperty('height', 1056);
    await expect(dialog.getByRole('button', { name: 'Download Image' })).toBeEnabled();
    await scan(page, 'portrait trainer card');
  });
}
