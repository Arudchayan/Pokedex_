import { test, expect } from './fixtures';
import { skipWalkthroughOnboarding } from './helpers';

test('team analysis keeps move advice readable and hazard and speed tables keyboard accessible', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  await skipWalkthroughOnboarding(page);
  await page.goto('/');
  for (const id of [1, 4, 6, 7, 25]) {
    if (id === 25) await page.locator('#main-search').fill('#25');
    await page
      .locator(`[data-poke-id="${id}"]`)
      .getByRole('button', { name: /add to team/i })
      .click();
  }
  await page.getByRole('button', { name: 'Show Details', exact: true }).click();
  const hazards = page.getByRole('region', { name: 'Entry hazards by Pokémon' });
  const speeds = page.getByRole('region', { name: 'Speed rankings' });
  await expect(hazards.getByRole('rowheader', { name: /charizard/i })).toBeVisible();
  for (let i = 0; i < 2; i++) {
    if (i) await page.keyboard.press('Shift+t');
    const advice = page.getByText(/Moves that damage or debilitate/);
    await expect(advice).toBeVisible();
    expect(await advice.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await expect(page.locator('.analysis-summary dd')).toHaveCount(6);
    await hazards.evaluate((el) => (el.scrollLeft = 0));
    await hazards.press('ArrowRight');
    await expect.poll(() => hazards.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
    await page.keyboard.press('Tab');
    await expect(speeds).toBeFocused();
    await speeds.press('End');
    await expect
      .poll(() => speeds.evaluate((el) => el.scrollTop + el.clientHeight))
      .toBeGreaterThanOrEqual(await speeds.evaluate((el) => el.scrollHeight - 1));
    await speeds.press('Home');
    await expect.poll(() => speeds.evaluate((el) => el.scrollTop)).toBe(0);
  }
});
