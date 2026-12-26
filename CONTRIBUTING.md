# Contributing

## Development Setup

1. Install Node.js 24.x and npm 11.x.
2. Install dependencies:
   `npm ci`
3. Run the app:
   `npm run dev`

## Before Opening a PR

Run `npm run format` and `npm run check`. The latter includes `npm run check:domain-tests`,
which checks test references and runs the full unit suite with per-file V8 thresholds for
`src/domain`. Open `coverage/index.html` to inspect uncovered code.

If end-to-end tests are changed, run:
`npx playwright install --with-deps chromium` followed by `npx playwright test`.
Set `PLAYWRIGHT_PORT=3114` to start an isolated server when port 3000 is busy.
The browser tests use local GraphQL fixtures. For failures, open the report with
`npx playwright show-report` or download the `playwright-failures` CI artifact.

## Dependency updates

Run `npm ci` and `npm audit` after updating the lockfile. Workbox 7.4.1 and
`graphql-config` 6 still request vulnerable `glob` and `minimatch` versions.
Remove their scoped overrides when upstream accepts patched versions. Verify
service worker precaching with `npm run build` and GraphQL generation with
`npm run codegen` followed by `npm run typecheck`. Code generation needs the live schema.

## Branch and Commit Guidelines

- Use feature branches from `master`.
- Keep PRs focused and small.
- Include tests for behavior changes.

## Pull Request Requirements

- Clear problem statement
- Summary of technical approach
- Test evidence
- Screenshots for UI changes

## Security

If you discover a vulnerability, follow `SECURITY.md` and report privately.
