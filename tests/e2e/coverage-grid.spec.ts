import { test, expect } from './fixtures';
import { skipWalkthroughOnboarding } from './helpers';

test('the sidebar shows all matchups and switches modes by keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  await skipWalkthroughOnboarding(page);
  await page.goto('/');
  for (const id of [1, 4, 6, 7, 25]) {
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
});
