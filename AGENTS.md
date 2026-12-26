# AGENTS.md

## Cursor Cloud specific instructions

This is a React 19 / Vite 8 / TypeScript 5.8 frontend SPA (Pokédex web app). It uses the public PokéAPI GraphQL endpoint, browser storage and a service worker. No backend or Docker setup is required.

### Prerequisites

- Node.js 24.x (specified in `.nvmrc`), npm 11.x
- Use `nvm use 24` if the default Node version differs

### Key commands

All standard scripts are in `package.json`. Quick reference:

| Task | Command |
|------|---------|
| Dev server | `npm run dev` (port 3000, host 0.0.0.0) |
| Lint | `npm run lint` |
| Format check | `npm run format` |
| Type check | `npm run typecheck` |
| Unit tests | `npm test` (Vitest) |
| Build | `npm run build` |
| Full check | `npm run check` (typecheck, lint, boundaries, unit tests, domain coverage and build) |
| E2E tests | `npx playwright install --with-deps chromium` then `npx playwright test --workers=1` |
| Live smoke tests | After `npm run build`, run `npx playwright test --config=tests/live/playwright.config.ts` |

### Non-obvious notes

- Use `npm ci` to install the locked dependencies. `.env` is optional. Leave `NODE_ENV` unset so Vite chooses the correct build mode.
- The Vite dev server listens on `0.0.0.0:3000` (not the Vite default 5173), configured in `vite.config.ts`.
- ESLint uses flat config (`eslint.config.js`).
- Playwright requires a separate Chromium install. The standard browser suite uses local fixtures. The live suite needs internet access and starts a production preview on port 4178.
- The `check:boundaries` script (`tsx scripts/check-import-boundaries.ts`) enforces architectural import rules; it runs as part of `npm run check`.
