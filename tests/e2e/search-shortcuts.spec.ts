import { test, expect } from './fixtures';
import { skipWalkthroughOnboarding } from './helpers';

test('character shortcuts stay off after reload and can be restored from Tools', async ({
  page,
}) => {
  await skipWalkthroughOnboarding(page);
  await page.goto('/');
  const tools = page.getByRole('button', { name: 'Tools', exact: true });
  const toggle = page.getByRole('switch', { name: 'Global character shortcuts' });
  await expect(tools).toBeVisible();
  await page.keyboard.press('Shift+/');
  await expect(toggle).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(toggle).toBeFocused();
  await page.keyboard.press('Space');
  await expect(toggle).not.toBeChecked();
  await page.keyboard.press('Escape');
  await expect(toggle).toBeHidden();

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(tools).toBeVisible();
  await tools.focus();
  for (const key of ['/', 'Shift+/', 'Shift+t', 'Shift+s', 'Shift+r']) {
    await page.keyboard.press(key);
    await expect(tools).toBeFocused();
  }
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Enable Shiny Mode' })).toBeVisible();
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeVisible();
  await page.keyboard.press('Escape');
  await tools.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Move Dex' })).toBeFocused();
  await page.keyboard.press('End');
  const item = page.getByRole('menuitem', { name: 'Keyboard Shortcuts' });
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp');
  await expect(item).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(toggle).not.toBeChecked();
  await toggle.press('Space');
  await page.keyboard.press('Escape');
  await expect(tools).toBeFocused();
  await page.keyboard.press('/');
  await expect(page.locator('#main-search')).toBeFocused();
});

test('mobile shortcuts switch works for this session when storage fails', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await skipWalkthroughOnboarding(page);
  await page.addInitScript(() => {
    for (const method of ['getItem', 'setItem'] as const) {
      const original = Storage.prototype[method];
      Storage.prototype[method] = function (key: string, value = '') {
        if (key === 'pokedex.characterShortcuts') throw new DOMException('Storage blocked');
        return Reflect.apply(original, this, [key, value]);
      };
    }
  });
  await page.goto('/');
  const open = async () => {
    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    await page.getByRole('button', { name: 'Keyboard Shortcuts' }).click();
  };
  await open();
  const toggle = page.getByRole('switch', { name: 'Global character shortcuts' });
  await expect(toggle).toBeChecked();
  await toggle.click();
  await expect(page.getByText(/applies until you reload/)).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('/');
  await expect(page.locator('#main-search')).not.toBeFocused();
  await page.keyboard.press('Shift+/');
  await expect(toggle).toBeHidden();
  await open();
  await expect(toggle).not.toBeChecked();
});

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
