import { readFile } from 'node:fs/promises';
import { test, expect } from './fixtures';
import { skipWalkthroughOnboarding } from './helpers';

test('trainer card exports the exact preview, including artwork and fallback slots on a phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await skipWalkthroughOnboarding(page);
  await page.route('https://raw.githubusercontent.com/**/1.png', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      headers: { 'access-control-allow-origin': '*' },
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="#ff00ff"/></svg>',
    })
  );
  await page.goto('/');
  for (const id of [1, 4]) {
    await page
      .locator(`[data-poke-id="${id}"]`)
      .getByRole('button', { name: /add to team/i })
      .click();
  }
  await page.getByRole('button', { name: /Team: 2\/6/ }).click();
  await page.getByRole('button', { name: /open full team builder/i }).click();
  await page.getByRole('button', { name: 'Show trainer card' }).click();
  const card = page.getByRole('dialog', { name: 'Trainer Card' });
  const id = card.getByText(/^ID No\. \d{5}$/);
  const initial = await id.innerText();
  await card.getByLabel('Trainer Name').fill('Paldea Scout');
  const preview = card.getByRole('img', { name: /Paldea Scout.*bulbasaur.*charmander/i });
  await expect(preview).toBeVisible();
  await expect(card.getByRole('status')).toContainText(/Missing artwork/);
  expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const data = await preview.evaluate((el: HTMLCanvasElement) => ({
    src: el.toDataURL('image/png'),
    sprite: [...el.getContext('2d')!.getImageData(176, 300, 1, 1).data],
  }));
  expect(data.sprite).toEqual([255, 0, 255, 255]);
  const pending = page.waitForEvent('download');
  await card.getByRole('button', { name: 'Download Image' }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe('Paldea_Scout_TrainerCard.png');
  const png = await readFile(await download.path());
  expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect(png.readUInt32BE(16)).toBe(672);
  expect(png.readUInt32BE(20)).toBe(1056);
  expect(png.equals(Buffer.from(data.src.split(',')[1], 'base64'))).toBe(true);
  await expect(id).toHaveText(initial);
});
