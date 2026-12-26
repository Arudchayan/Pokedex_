import { expect, test } from './fixtures';
import { skipWalkthroughOnboarding } from './helpers';

for (const previews of [true, false]) {
  test(`the walker picker preserves all 100 choices with previews ${previews ? 'on' : 'off'}`, async ({
    page,
  }) => {
    const key = 'pokedex_walkers_settings_v1';
    await skipWalkthroughOnboarding(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.addInitScript(
      ({ key, previews }) => {
        if (localStorage.getItem(key)) return;
        localStorage.setItem('pokedex.animatedSprites', String(previews));
        localStorage.setItem(
          key,
          JSON.stringify({ enabled: false, rosterMode: 'choose', chosenSpecies: ['mudkip'] })
        );
      },
      { key, previews }
    );
    await page.goto('/');
    const open = async () => {
      await page.getByRole('button', { name: 'Tools', exact: true }).click();
      await page.getByRole('menuitem', { name: /Pokémon Walkers/ }).click();
    };
    await open();
    const dialog = page.getByRole('dialog');
    const filter = dialog.getByLabel('Search walker species');
    const button = (name: string) => dialog.getByRole('button', { name, exact: true });
    await filter.fill('treecko');
    await button('Add 1 match').click();
    await expect(dialog.getByText(/2 of 100 selected/)).toBeVisible();
    await filter.clear();
    await button('Add first 98').click();
    await expect(dialog.getByText(/100 of 100 selected.*Remove a species/)).toBeVisible();
    await filter.fill('pikachu');
    await expect(button('pikachu')).toBeDisabled();
    await expect(button('Add matches')).toBeDisabled();
    await filter.fill('abra');
    await button('abra').click();
    await filter.fill('pikachu');
    await button('pikachu').click();
    await expect(button('pikachu')).toHaveAttribute('aria-pressed', 'true');
    await expect(button('pikachu').locator('img')).toHaveCount(previews ? 1 : 0);
    await button('Save').click();
    await page.reload();
    const saved: string[] = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)!).chosenSpecies,
      key
    );
    expect(new Set(saved).size).toBe(100);
    expect(saved).toHaveLength(100);
    expect(saved.slice(0, 2)).toEqual(['mudkip', 'treecko']);
    expect(saved.at(-1)).toBe('pikachu');
    expect(saved).toContain('arceus_bug');
    expect(saved).not.toContain('abra');
    await open();
    await expect(dialog.getByText(/100 of 100 selected/)).toBeVisible();
    await filter.fill('mudkip');
    await expect(button('mudkip')).toHaveAttribute('aria-pressed', 'true');
  });
}
