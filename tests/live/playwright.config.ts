import { defineConfig } from '@playwright/test';

// Opt-in release smoke test: uses the built service worker and the live catalog.
const port = Number(process.env.PLAYWRIGHT_PORT ?? 4178);
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: '.',
  timeout: 120_000,
  retries: 0,
  workers: 1,
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    browserName: 'chromium',
    reducedMotion: 'reduce',
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: `npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
    cwd: process.cwd(),
  },
});
