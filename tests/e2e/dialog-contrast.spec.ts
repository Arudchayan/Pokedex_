import axe from 'axe-core';
import { expect, test } from './fixtures';

for (const theme of ['light', 'dark']) {
  test(`walker dialog heading stays readable during ${theme} mode entry`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');
    const menu = page.getByRole('button', { name: 'Open navigation menu' });
    await expect(menu).toBeVisible();
    if (theme === 'light') await page.keyboard.press('Shift+t');
    await expect(page.locator('html.dark')).toHaveCount(theme === 'dark' ? 1 : 0);
    await page.evaluate(axe.source);

    // Pause before the first paint so test speed cannot change which frame axe sees.
    await page.addStyleTag({
      content: '[role="dialog"] > * { animation-play-state: paused !important; }',
    });
    await menu.click();
    await page.getByRole('button', { name: 'Pokémon Walkers' }).click();
    const heading = page.getByRole('dialog').getByRole('heading', { name: /Walkers Settings/ });
    const frame = await heading.evaluate((title) => {
      const panel = title.closest('[role="dialog"] > *')!;
      const [animation] = panel.getAnimations();
      if (!animation?.effect) throw new Error('Expected to sample the dialog entry animation.');
      animation.currentTime = Number(animation.effect.getTiming().duration) / 4;
      return { opacity: getComputedStyle(panel).opacity, y: title.getBoundingClientRect().top };
    });
    await expect(heading).toBeInViewport({ ratio: 1 });
    const result = await heading.evaluate(async (title) => {
      const scanner = (window as Window & { axe: typeof axe }).axe;
      const { violations, passes } = await scanner.run(title, { runOnly: ['color-contrast'] });
      return {
        issues: violations.flatMap((rule) => rule.nodes.map((node) => node.failureSummary)),
        passed: passes.some((rule) => rule.nodes.length > 0),
      };
    });
    expect(result.issues, JSON.stringify(frame)).toEqual([]);
    expect(result.passed).toBe(true);
    expect(frame.opacity).toBe('1');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.getByRole('dialog').locator('.modal-panel')).toHaveCSS(
      'animation-name',
      'none'
    );
  });
}
