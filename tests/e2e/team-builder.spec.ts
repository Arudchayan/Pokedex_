import { test, expect } from './fixtures';
import { skipWalkthroughOnboarding } from './helpers';

for (const roster of ['empty', 'populated']) {
  test(`mobile Team tools follows keyboard order (${roster} roster)`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await skipWalkthroughOnboarding(page);
    await page.goto('/');
    const populated = roster === 'populated';
    if (populated) {
      await page
        .locator('[data-poke-id="1"]')
        .getByRole('button', { name: /add to team/i })
        .click();
    }
    await page.getByRole('button', { name: populated ? /Team: 1\/6/ : /Team: 0\/6/ }).click();
    await page.getByRole('button', { name: 'Edit team' }).click();
    const builder = page.getByRole('dialog', { name: 'Team Builder' });
    const tools = builder.locator('summary').filter({ hasText: 'Team tools' });
    const analysis = builder.getByRole('button', { name: 'Team analysis', exact: true });
    const previous = builder.getByRole('button', {
      name: populated ? 'Clear team' : 'Export team',
    });
    await expect(tools).toBeVisible();
    for (let i = 0; i < 30 && !(await tools.evaluate((el) => el.matches(':focus'))); i++) {
      await page.keyboard.press('Tab');
    }
    await expect(tools).toBeFocused();
    if (!populated) await page.keyboard.press('Enter');
    await expect(analysis).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(analysis).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(tools).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(previous).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(tools).toBeFocused();
    await page.keyboard.press('Space');
    await expect(analysis).toBeHidden();
    await page.keyboard.press('Tab');
    await expect(
      builder.getByRole('button', {
        name: populated ? 'Show Details' : 'Done, close full team builder',
      })
    ).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(tools).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(builder).toBeHidden();
  });
}

test('a short desktop sidebar can reach the saved library without losing the roster', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 600 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await skipWalkthroughOnboarding(page);
  await page.goto('/');
  const team = page.getByRole('complementary', { name: 'Team builder' });
  await expect(team.getByRole('button', { name: /Add a Pokémon to slot/ })).toHaveCount(6);
  const trainerCard = team.getByRole('button', { name: 'Show trainer card' });
  await expect(trainerCard).toHaveCount(0);
  const tools = team.getByText('Team tools', { exact: true });
  await tools.press('Enter');
  await expect(trainerCard).toBeVisible();
  await tools.press('Enter');
  await expect(trainerCard).toHaveCount(0);
  await page
    .locator('[data-poke-id="4"]')
    .getByRole('button', { name: /add to team/i })
    .click();
  await page
    .locator('[data-poke-id="6"]')
    .getByRole('button', { name: /add to team/i })
    .click();
  await expect(team).toContainText('2 weak to Water by type.');
  await expect(trainerCard).toBeVisible();
  // Leave exactly Bulbasaur, Squirtle and Pikachu available for the three additions.
  await page.locator('#main-search').fill('u');
  await expect(page.getByRole('gridcell')).toHaveCount(3);
  await team.getByRole('button', { name: 'Random team members for empty slots' }).click();
  await expect(team).toContainText('5/6');
  const last = team.getByRole('button', { name: 'Show Details' });
  await last.focus();
  await expect(last).toBeInViewport({ ratio: 1 });
  expect(await team.evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollTop > 0)).toBe(
    true
  );
  const save = team.getByRole('button', { name: 'Save or load a team' });
  await save.click();
  await expect(page.getByRole('dialog', { name: 'Saved Teams' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(save).toBeFocused();
  await expect(team.getByRole('article')).toHaveCount(5);
});

for (const width of [320, 1440]) {
  test(`rapid team changes leave one usable notification at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await skipWalkthroughOnboarding(page);
    await page.goto('/');
    const notice = page.locator('[data-inert-exempt] [role="alert"]');
    for (const id of [1, 4, 6]) {
      const card = page.locator(`[data-poke-id="${id}"]`);
      await card.getByRole('button', { name: /^Add .*to team$/i }).click();
      await expect(notice).toHaveCount(1);
      await expect(notice).toContainText(/Added .* to team!/i);
    }
    await expect(notice).toContainText(/Added charizard to team!/i);
    await expect(notice).toBeInViewport({ ratio: 1 });
    await expect(notice).toHaveAttribute('aria-live', 'polite');
    if (width === 320) {
      await page.getByRole('button', { name: /Team: 3\/6/ }).click();
    }
    const planner =
      width === 320 ? page.getByRole('dialog') : page.locator('aside[aria-label="Team builder"]');
    await planner.getByRole('button', { name: /Remove charizard from team/i }).click();
    await expect(notice).toHaveText('Removed from team');
    await notice.getByRole('button', { name: 'Dismiss notification' }).click();
    await expect(notice).toHaveCount(0);
  });
}

test('Full Team Builder Flow: Search, Add, DnD, Undo, Export', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await skipWalkthroughOnboarding(page);
  await page.goto('/');
  const team = page.locator('aside[aria-label="Team builder"]');
  const members = team.getByRole('article');
  const cards = page.locator('[data-poke-id]');
  await expect(cards.getByRole('button', { name: /View details for Bulbasaur/i })).toBeVisible();

  for (const name of ['Pikachu', 'Charizard']) {
    await page.locator('#main-search').fill(name);
    await expect(cards).toHaveCount(1);
    await expect(
      cards.getByRole('button', { name: new RegExp(`View details for ${name}`, 'i') })
    ).toBeVisible();
    await cards.getByRole('button', { name: new RegExp(`^Add (${name} )?to team$`, 'i') }).click();
    await expect(team).toContainText(new RegExp(name, 'i'));
  }

  await expect(members).toHaveText([/Pikachu/i, /Charizard/i]);
  const handle = team.getByRole('button', { name: /Reorder Pikachu/i });
  await handle.focus();
  await expect(handle).toBeFocused();
  await page.keyboard.press('Space');
  await expect(handle).toHaveAttribute('aria-pressed', 'true');
  // Wait for dnd-kit to measure the slots and announce each target before dropping.
  const dragStatus = team.getByRole('status').filter({ hasText: /Draggable item 25/i });
  await expect(dragStatus).toContainText('over droppable area 25');
  await page.keyboard.press('ArrowDown');
  await expect(dragStatus).toContainText('over droppable area 6');
  await page.keyboard.press('Space');
  await expect(members).toHaveText([/Charizard/i, /Pikachu/i]);

  await team.getByRole('button', { name: 'Undo last action' }).click();
  await expect(members).toHaveText([/Pikachu/i, /Charizard/i]);

  await team.getByRole('button', { name: 'Export team' }).click();
  const dialog = page.getByRole('dialog', { name: /Export Team/i });
  await expect(dialog).toContainText('Copy this text to share your team');
  await expect(dialog.getByRole('textbox')).toHaveValue('Pikachu\n\nCharizard');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).not.toBeVisible();
});
