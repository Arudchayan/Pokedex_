import axe from 'axe-core';
import { TYPE_RELATIONS } from '../../src/domain/typeRelations';
import { expect, test } from './fixtures';
import { skipWalkthroughOnboarding } from './helpers';

for (const theme of ['light', 'dark']) {
  for (const phone of [false, true]) {
    test(`type chart: ${theme} ${phone ? 'phone' : 'desktop'}`, async ({ page }) => {
      await page.setViewportSize(
        phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }
      );
      await skipWalkthroughOnboarding(page);
      await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
      await page.goto('/');
      await page.addStyleTag({ content: '[role=dialog] > div { animation: none !important; }' });
      await page
        .getByRole('button', { name: phone ? 'Open navigation menu' : 'Tools', exact: true })
        .click();
      await page.getByText('Type Chart', { exact: true }).filter({ visible: true }).click();
      const region = page.getByRole('region', { name: 'Type matchups' });
      await expect(region).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(await page.locator('html').evaluate((el) => el.classList.contains('dark'))).toBe(
        theme === 'dark'
      );
      await region.focus();
      await expect(region).toBeFocused();
      const rows = region.getByRole('rowheader');
      const columns = region.locator('th[scope=col]');
      await expect(rows).toHaveCount(18);
      await expect(columns).toHaveCount(18);
      const types = await rows.allTextContents();
      expect(await columns.allTextContents()).toEqual(types);
      expect([...types].sort()).toEqual(Object.keys(TYPE_RELATIONS).sort());
      const symbols: Record<number, string> = { 0: '0×', 0.5: '½×', 1: '', 2: '2×' };
      expect(
        await region
          .getByRole('cell')
          .evaluateAll((cells) =>
            cells.map((cell) => [cell.getAttribute('aria-label'), cell.textContent])
          )
      ).toEqual(
        types.flatMap((attack) =>
          types.map((defense) => {
            const value = TYPE_RELATIONS[attack][defense] ?? 1;
            return [`${attack} attacking ${defense}: ${value} times damage`, symbols[value]];
          })
        )
      );
      expect(
        await region.locator('th span').evaluateAll((labels) =>
          labels.every((label) => {
            const box = label.getBoundingClientRect();
            const cell = label.parentElement!.getBoundingClientRect();
            return (
              label.scrollWidth <= label.clientWidth &&
              box.top >= cell.top &&
              box.bottom <= cell.bottom &&
              box.left >= cell.left &&
              box.right <= cell.right
            );
          })
        )
      ).toBe(true);
      await expect(region.getByRole('cell').first()).toBeInViewport({ ratio: 1 });
      if (phone) {
        await region.press('ArrowRight');
        await expect.poll(() => region.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
        await region.evaluate((el) => el.scrollTo(el.scrollWidth, el.scrollHeight));
        await expect(region.locator('thead th').first()).toBeInViewport({ ratio: 1 });
      } else {
        expect(
          await region.evaluate(
            (el) => el.scrollWidth === el.clientWidth && el.scrollHeight === el.clientHeight
          )
        ).toBe(true);
      }
      for (const locator of [rows, columns]) {
        await expect(locator.last().locator('span')).toBeInViewport({ ratio: 1 });
      }
      await expect(region.getByRole('cell').last()).toBeInViewport({ ratio: 1 });
      await page.evaluate(axe.source);
      const violations = await page.evaluate(async () => {
        const result = await (window as Window & { axe: typeof axe }).axe.run(
          '[role=dialog]:has(table)'
        );
        return result.violations.map((v) => [v.id, v.nodes[0].failureSummary]);
      });
      expect(violations).toEqual([]);
    });
  }
}
