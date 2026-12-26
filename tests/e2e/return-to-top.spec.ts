import { expect, test } from './fixtures';
import { species } from './pokeapi';

test('return to top stays inside the header and restores focus without motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const pokemon = Array.from({ length: 1025 }, (_, i) =>
    species(i + 1, `pokemon-${i + 1}`, 'overgrow', 'grass')
  );
  await page.route('https://graphql.pokeapi.co/v1beta2', (route) =>
    route.request().postData()?.includes('fetchAllPokemon')
      ? route.fulfill({ json: { data: { pokemon } } })
      : route.fallback()
  );
  await page.goto('/');
  await expect(page.getByRole('gridcell').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const header = page.getByRole('banner');
  const top = header.getByRole('button', { name: 'Scroll to top' });
  for (const [width, height] of [
    [1024, 700],
    [320, 568],
    [1440, 700],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(page.getByRole('grid')).toHaveAttribute(
      'aria-colcount',
      width === 1024 ? '3' : width === 320 ? '2' : '4'
    );
    const original = await header.getByRole('heading').boundingBox();
    await page.evaluate(() => window.scrollTo(0, 520));
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
    await expect(top).toBeInViewport({ ratio: 1 });
    expect(
      await top.evaluate(
        (el) =>
          el.getBoundingClientRect().bottom <= el.closest('header')!.getBoundingClientRect().bottom
      )
    ).toBe(true);
    expect(await header.getByRole('heading').boundingBox()).toEqual(original);
    await top.press('Enter');
    await expect(page.getByRole('main')).toBeFocused();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await expect(top).toHaveCount(0);
  }
});
