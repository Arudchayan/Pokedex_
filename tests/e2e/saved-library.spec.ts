import { test, expect } from './fixtures';
import { skipWalkthroughOnboarding } from './helpers';

test('the phone library fits a full name, describes its actions and restores focus after deletion', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await skipWalkthroughOnboarding(page);
  await page.goto('/');
  await page
    .locator('[data-poke-id="4"]')
    .getByRole('button', { name: /add to team/i })
    .click();
  await page.getByRole('button', { name: /Team: 1\/6/ }).click();
  await page.getByRole('button', { name: /open full team builder/i }).click();
  const saveTeam = page.getByRole('button', { name: 'Save or load a team' });
  await saveTeam.click();
  const library = page.getByRole('dialog', { name: 'Saved Teams' });
  const name = library.getByLabel('New team name');
  const save = library.getByRole('button', { name: 'Save', exact: true });
  await name.fill('<>');
  await save.click();
  await expect(library.getByRole('alert')).toHaveText(/valid characters/);
  const title = 'Amphibious field squad (North)';
  await name.fill(title);
  await name.press('Enter');
  await expect(name).toHaveValue('');
  const roster = library.getByRole('article', { name: title });
  await expect(roster.getByRole('button', { name: 'Load' })).toHaveAccessibleDescription(title);
  const remove = roster.getByRole('button', { name: 'Delete team' });
  await expect(remove).toHaveAccessibleDescription(title);
  expect(
    await library.evaluate((el) =>
      [...el.querySelectorAll('div,article,h4,footer,button')]
        .filter((e) => e.scrollWidth > e.clientWidth + 1)
        .map((e) => e.className)
    )
  ).toEqual([]);
  await remove.click();
  const confirm = roster.getByRole('button', { name: 'Confirm deletion' });
  await expect(confirm).toHaveAccessibleDescription(title);
  await confirm.press('Enter');
  await expect(roster).toHaveCount(0);
  await expect(name).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(saveTeam).toBeFocused();
});
