import { expect, test } from '@playwright/test';

// Measure the first screen in fresh contexts, independently of service worker caches.
// Only the connection preference is simulated; responses come from the public services.
test.use({ serviceWorkers: 'block' });

for (const [width, height, minimumCards] of [
  [1440, 900, 8],
  [390, 844, 4],
]) {
  for (const saveData of [false, true]) {
    test(`catalog at ${width}px, Save-Data ${saveData}`, async ({ page, context }, testInfo) => {
      await page.setViewportSize({ width, height });
      await page.addInitScript((enabled) => {
        Object.defineProperty(navigator, 'connection', {
          value: Object.assign(new EventTarget(), { effectiveType: '4g', saveData: enabled }),
        });
      }, saveData);

      const session = await context.newCDPSession(page);
      await session.send('Network.enable');
      const transfers = new Map<string, number>();
      const images: string[] = [];
      session.on('Network.requestWillBeSent', ({ requestId, request }) => {
        if (request.url.includes('/sprites/pokemon/')) {
          transfers.set(requestId, 0);
          images.push(request.url);
        }
      });
      session.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => {
        if (transfers.has(requestId)) transfers.set(requestId, encodedDataLength);
      });
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      const cards = page.getByRole('gridcell');
      await expect(cards.first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      // Include the complete first batch, even images just beyond the bottom edge.
      await page.waitForLoadState('networkidle');
      const layout = await cards.evaluateAll((elements) => {
        const boxes = elements.map((element) => element.getBoundingClientRect());
        return {
          firstY: Math.round(boxes[0].top),
          fullCards: boxes.filter(({ top, bottom }) => top >= 0 && bottom <= innerHeight).length,
          overflow: document.documentElement.scrollWidth - innerWidth,
        };
      });
      const bytes = [...transfers.values()].reduce((sum, size) => sum + size, 0);
      const sample = { width, height, saveData, ...layout, requests: images.length, bytes };
      console.log(JSON.stringify(sample));
      await testInfo.attach('catalog', {
        contentType: 'application/json',
        body: JSON.stringify({ ...sample, images }, null, 2),
      });
      await testInfo.attach('first screen', {
        contentType: 'image/png',
        body: await page.screenshot({ animations: 'disabled' }),
      });
      expect(layout.overflow).toBe(0);
      expect(layout.fullCards).toBeGreaterThanOrEqual(minimumCards);
      expect(images.length).toBeGreaterThanOrEqual(minimumCards);
      expect(images.length).toBeLessThanOrEqual(width === 390 ? 10 : 16);
      const desktopBudget = saveData ? 32 : 256;
      expect(bytes).toBeLessThanOrEqual((width === 390 ? desktopBudget / 2 : desktopBudget) * 1024);
      expect([...transfers.values()].every((size) => size > 0)).toBe(true);
      for (const url of images) {
        expect(url.includes('/official-artwork/')).toBe(!saveData);
        if (!saveData) expect(url).toMatch(/\/v1\/\d+\.webp$/);
      }
      const decoded = await cards.locator('.dex-art img').evaluateAll(async (images) => {
        const visible = images.filter((image) => {
          const { top, bottom } = image.getBoundingClientRect();
          return bottom > 0 && top < innerHeight;
        });
        await Promise.all(visible.map((image) => (image as HTMLImageElement).decode()));
        return visible.length;
      });
      expect(decoded).toBeGreaterThanOrEqual(layout.fullCards);
    });
  }
}
