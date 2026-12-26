import { expect, test, type Page, type Response } from '@playwright/test';

test.use({ reducedMotion: 'no-preference', serviceWorkers: 'block' });

// Inspect the response Chromium already downloaded. A still GIF also passes img.decode().
async function checkAnimation(page: Page, response: Response) {
  const frames = await page.evaluate(
    async (encoded) => {
      const data = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
      const decoder = new ImageDecoder({ type: 'image/gif', data });
      try {
        await decoder.tracks.ready;
        const count = decoder.tracks.selectedTrack?.frameCount ?? 0;
        let first: Uint8ClampedArray | undefined;
        for (let frameIndex = 0; frameIndex < count; frameIndex++) {
          const { image } = await decoder.decode({ frameIndex });
          try {
            const canvas = new OffscreenCanvas(image.displayWidth, image.displayHeight);
            const context = canvas.getContext('2d')!;
            context.drawImage(image, 0, 0);
            const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
            if (!first) first = pixels;
            else if (pixels.some((value, i) => value !== first![i]))
              return { count, changed: true };
          } finally {
            image.close();
          }
        }
        return { count, changed: false };
      } finally {
        decoder.close();
      }
    },
    (await response.body()).toString('base64')
  );
  expect(frames.count, response.url()).toBeGreaterThan(1);
  expect(frames.changed, response.url()).toBe(true);
  return frames.count;
}

for (const [width, height, visible] of [
  [1440, 900, 8],
  [390, 844, 4],
]) {
  test(`animated grid and profile at ${width}px`, async ({ page, context }, testInfo) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'connection', {
        value: Object.assign(new EventTarget(), { effectiveType: '4g', saveData: false }),
      });
    });
    const session = await context.newCDPSession(page);
    await session.send('Network.enable');
    const requests = new Map<string, { url: string; bytes: number }>();
    session.on('Network.requestWillBeSent', ({ requestId, request }) => {
      if (request.url.includes('/sprites/pokemon/') || request.url.includes('/media/'))
        requests.set(requestId, { url: request.url, bytes: 0 });
    });
    session.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => {
      const request = requests.get(requestId);
      if (request) request.bytes = encodedDataLength;
    });
    const sprites = new Map<string, Response>();
    page.on('response', (response) => {
      if (/\/showdown\/(shiny\/)?1\.gif$/.test(response.url()))
        sprites.set(response.url(), response);
    });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.guide-total')).toContainText('1,025');
    const gifs = page.locator('.dex-art img[src$=".gif"]');
    await expect(gifs).toHaveCount(visible);
    await gifs.evaluateAll((imgs) =>
      Promise.all(imgs.map((el) => (el as HTMLImageElement).decode()))
    );
    const walkers = page.locator('img[src*="/media/"][src$="_8fps.gif"]');
    await expect(walkers).toHaveCount(3);
    const roster = await walkers.evaluateAll(async (imgs) =>
      Promise.all(
        imgs.map(async (el) => {
          const img = el as HTMLImageElement;
          await img.decode();
          return img.alt;
        })
      )
    );
    expect(new Set(roster).size).toBe(3);
    await page.waitForLoadState('networkidle');
    const images = Array.from(requests.values());
    const bytes = (fragment: string) =>
      images.filter((i) => i.url.includes(fragment)).reduce((sum, i) => sum + i.bytes, 0);
    const sample = {
      width,
      thumbnails: bytes('/official-artwork/'),
      gifs: bytes('/showdown/'),
      walkers: bytes('/media/'),
      total: images.reduce((sum, image) => sum + image.bytes, 0),
      roster,
    };
    console.log(JSON.stringify(sample));
    await testInfo.attach('Animated first screen', {
      body: JSON.stringify({ sample, images }),
      contentType: 'application/json',
    });
    await testInfo.attach('Animated catalog', {
      body: await page.screenshot(),
      contentType: 'image/png',
    });
    expect(images.filter((i) => i.url.includes('/showdown/'))).toHaveLength(visible);
    expect(images.filter((i) => i.url.includes('/media/'))).toHaveLength(3);
    expect(sample.walkers).toBeGreaterThan(0);
    expect(sample.total).toBe(sample.thumbnails + sample.gifs + sample.walkers);
    expect(images.every((i) => i.bytes > 0)).toBe(true);
    expect(sample.thumbnails).toBeGreaterThan(0);
    expect(sample.thumbnails).toBeLessThanOrEqual((width === 1440 ? 256 : 128) * 1024);
    expect(sample.gifs).toBeGreaterThan(0);
    expect(sample.gifs).toBeLessThanOrEqual((width === 1440 ? 512 : 256) * 1024);
    const tile = page.locator('[data-poke-id="1"] .dex-art img');
    const regularUrl = (await tile.getAttribute('src'))!;
    const regularFrames = await checkAnimation(page, sprites.get(regularUrl)!);
    await page.locator('[data-poke-id="1"] [data-entry-details]').press('Enter');
    const hero = page.locator('.species-plate img');
    await expect(hero).toHaveAttribute('src', /showdown\/1\.gif$/);
    await expect(hero).toHaveAttribute('src', regularUrl);
    await hero.evaluate((img: HTMLImageElement) => img.decode());
    await page.getByRole('dialog').getByLabel('Toggle shiny').click();
    await expect(hero).toHaveAttribute('src', /showdown\/shiny\/1\.gif$/);
    await hero.evaluate((img: HTMLImageElement) => img.decode());
    const shinyFrames = await checkAnimation(page, sprites.get((await hero.getAttribute('src'))!)!);
    console.log(JSON.stringify({ width, regularFrames, shinyFrames }));
    await testInfo.attach('Animated profile', {
      body: await page.screenshot(),
      contentType: 'image/png',
    });
    await page.getByRole('dialog').getByLabel('Sprite Style').selectOption('Gen 2: Gold');
    await expect(hero).toHaveAttribute('src', /gold\/shiny\/1\.png$/);
  });
}
