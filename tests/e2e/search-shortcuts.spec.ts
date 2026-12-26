import { test, expect } from '@playwright/test';
import { skipWalkthroughOnboarding } from './helpers';

test('Search shortcut focuses input and clear resets query', async ({ page }) => {
  await skipWalkthroughOnboarding(page);
  await page.goto('/');

  const searchInput = page.locator('#main-search');
  await expect(searchInput).toBeVisible({ timeout: 10000 });

  const bulbasaur = page.getByRole('button', { name: /View details for Bulbasaur/i });
  await expect(bulbasaur).toBeVisible();

  await page.keyboard.press('/');
  await expect(searchInput).toBeFocused();

  await searchInput.fill('Pikachu');
  await expect(bulbasaur).toHaveCount(0);
  await expect(page.getByLabel(/View details for Pikachu/i).first()).toBeVisible();

  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(searchInput).toHaveValue('');
  await expect(bulbasaur).toBeVisible();
});
