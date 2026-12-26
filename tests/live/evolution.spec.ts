import { expect, test } from '@playwright/test';
import axe from 'axe-core';

test('evolution routes retain alternate methods, form constraints and trade items', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.evaluate(axe.source);
  const paths = page.getByRole('list', { name: 'Evolution paths' });
  const dialog = page.getByRole('dialog');
  const examples = [
    ['0740', 'crabominable', /ice stone/i, /Mount Lanakila/i],
    ['0233', 'porygon2', /Hold Up-Grade/i, /Hold dubious disc/i],
    ['0464', 'rhyperior', /Hold protector/i, /Use protector/i],
    ['0466', 'electivire', /Hold electirizer/i, /Use electirizer/i],
    ['0350', 'milotic', /Hold prism scale/i, /Beauty 170\+/i],
    ['0133', 'eevee', /High friendship/i, /Knows a Fairy-type move/i],
    ['0869', 'alcremie', /Spin clockwise/i, /Spin either way for over 10 seconds/i],
  ] as const;
  for (const [id, name, first, second] of examples) {
    await page.locator('#main-search').fill(`#${id}`);
    await page.getByRole('button', { name: new RegExp(`View details for ${name}`, 'i') }).click();
    await expect(
      paths.getByRole('button', { name: new RegExp(`${name} viewing`, 'i') })
    ).toBeDisabled();
    if (name === 'alcremie') {
      const more = paths.locator('summary');
      await more.press('Enter');
      await expect(paths.locator('.evolution-method')).toHaveCount(63);
    }
    if (name === 'eevee') {
      await expect(
        paths.getByRole('list', { name: 'Evolutions of eevee' }).locator(':scope > li')
      ).toHaveCount(8);
    }
    await expect(paths).toContainText(first);
    await expect(paths).toContainText(second);
    await expect(paths).not.toContainText(/Item \d+|meteorite|SPIN_DIR/);
    await paths.scrollIntoViewIfNeeded();
    const result = await paths.evaluate(async (el) => {
      await document.fonts.ready;
      const clipped = [el, ...el.querySelectorAll('*')]
        .filter((node) => node.clientWidth > 1 && node.scrollWidth > node.clientWidth + 1)
        .map((node) => node.className);
      const { violations, incomplete } = await (window as Window & { axe: typeof axe }).axe.run(
        el,
        {
          runOnly: {
            type: 'tag',
            values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
          },
        }
      );
      return { clipped, violations, incomplete: incomplete.map((check) => check.id) };
    });
    await test
      .info()
      .attach(name, { contentType: 'application/json', body: JSON.stringify(result) });
    expect.soft(result.clipped, name).toEqual([]);
    expect.soft(result.violations, name).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  }
});
