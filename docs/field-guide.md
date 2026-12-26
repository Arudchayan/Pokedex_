# Field guide release criteria

Reference commit: `352603c`. Tests run on Windows with Node 24.19.0, npm 11.17.0 and Playwright Chromium. Use `npm ci` and the locked browser version. The product is a client-side reference and team planner for National Dex entries 1–1025. Local teams, shared URLs, saved preferences, the three theme styles, tools and optional tours must survive the changes.

## Before and after

- **Desktop, 1440×900:** [original](../assets/screenshots/before-1440.png) · [field guide](../assets/screenshots/home.png) · [light theme](../assets/screenshots/light.png). The first card moved from y=859 to y=260. Eight cards fit entirely on screen, up from zero.
- **Phone, 390×844:** [original](../assets/screenshots/before-390.png) · [field guide](../assets/screenshots/home-390.png). The first card moved from y=333 to y=282. Four complete cards fit, up from two. The team shortcut moved into the header.
- **Other widths:** [320px](../assets/screenshots/home-320.png) · [1024px](../assets/screenshots/home-1024.png). The catalog fits four and three complete cards respectively. No horizontal page overflow occurred at any of the four widths. The browser tests switch between Scroll and Pages with 1,025 favorites.
- **Team planning:** [edited roster](../assets/screenshots/team-builder.png) · [recovery screen](../assets/screenshots/recovery.png). In a disposable browser profile, importing Galarian Weezing, saving the editor, removing URL state and reloading kept `Ability: Neutralizing Gas`. Appending `!` to the stored record paused writes. The original download and retained copy both matched the damaged text. Repair restored the exact export.

The candidate screenshots and the Weezing recovery exercise used a local production build of the combined changes through [#186](https://github.com/Arudchayan/Pokedex_/pull/186) at `4f6100c`, [#188](https://github.com/Arudchayan/Pokedex_/pull/188), [#190](https://github.com/Arudchayan/Pokedex_/pull/190) and [#191](https://github.com/Arudchayan/Pokedex_/pull/191). The screenshots use the live service, with the service worker blocked to capture the layout without offline-ready notifications. The separate offline test requires an active service worker.

## Scoring method

Ten dimensions worth ten points each. Each dimension starts with the stated credit for verified existing capabilities. The balance consists of named, independently testable improvements. Regressions lose the associated credit. This is a product review rubric; it does not certify accessibility, battle legality or field performance. Require at least 90 points, no known data-loss issue, no unresolved critical review finding, passing integrated build, tests and required CI before release.

1. **Discovery · 5.** Name, type, generation, stat and ability filtering already work (one each). Add exact padded number search (1), printed names (1), favorites-only results (1), visible result count (1) and a search debounce of at most 150 ms (1).
2. **Design and layout · 4.** Two mobile columns, tablet side-by-side filtering, no page overflow at 390px and intact branding (one each). Add two complete rows at 1440×900 (2), no welcome interruption (1), legible controls at 320px (1), self-hosted typography (1) and a consistent header, card and team visual system across light and dark (1).
3. **Accessibility · 6.** Skip link, visible focus, drawer focus containment, loading and error announcements, and labeled selectors (one each). Add independent keyboard card actions (1), selector-safe detail shortcuts (1), touch navigation at 390px (1) and stacked overlay focus and scroll tests (1).
4. **Team planning · 6.** Six slots, reorder, saves, coverage analysis, undo and Showdown export (one each). Add game-specific move choices (2), a clear indication of incompatible choices (1) and legible sidebar actions at 1024px (1).
5. **User data · 4.** Local persistence, backup validation, sharing and opt-in analytics (one each). Preserve customizations on reload (2), confirm conflicting links (1), retain legacy records on failed migration (1), restore a collection of 50 full teams (2).
6. **Mechanics · 5.** Existing type chart, dual-type calculations, base stats, natures and generation controls (one each). Add API-shaped ability regression tests including immunity and power (2), correct Timer Ball progression (1), maximum eligible wormhole chance (1) and ordinary versus Brilliant odds (1).
7. **Data reliability · 5.** Bounded retry, manual retry, cache, deep links and regional selection (one each). Add latest-request-wins across sort modes (1), regional request deduplication (1), explicit encounter failure with retry (1), searchable items beyond ID 1000 (1) and stale catalog fallback (1).
8. **Performance · 6.** Virtualized catalog, worker filtering, ID-only responses, lazy tools, IndexedDB and service worker (one each). Keep each of the three secondary indexes bounded below 100 rows (one each), avoid render-blocking external font CSS (1).
9. **Dependency safety · 4.** Lockfile, CSP, secret scanning and CodeQL (one each). Eliminate critical audit advisories (2), eliminate high advisories (2), eliminate lower-severity advisories (1) and verify installation from the updated lockfile (1).
10. **Engineering confidence · 6.** Type checking, lint, boundary rules, unit coverage, browser tests and a production build (one each). Add deterministic search and team export journeys (1), executed domain coverage gate (1), consistent setup instructions (1) and a clean integrated test run with no retries (1).

## Baseline observations

- Total: **51/100**. Live Chromium session after loading the catalog at 1440×900: first card top 859 CSS pixels, zero full cards. At 390×844: 333 pixels, two full cards. Geometry excludes the welcome overlay. The first-visit timer can cover the results after one second.
- `npm run check`: 716 of 717 tests passed, one 5-second timeout in `FilterControlsA11y`. Lint: 143 warnings and zero errors. A separate `npm run build` succeeded, entry JS 83.85 kB gzip, CSS 17.84 kB gzip, 64 precached files. These entry sizes exclude other chunks.
- `npx playwright test --workers=3 --retries=0`: 55 of 57 passed. Two page-creation timeouts occurred under concurrent load. Hardware contention is a plausible cause. Do not interpret these as two proven product defects.
- Full `npm audit`: 59 findings (2 critical, 47 high, 9 moderate, 1 low). `--omit=dev`: 15 (1 critical, 6 high, 7 moderate, 1 low). Counts include transitive packages and build tooling; they do not measure browser exploitability.

### Production comparison

The original setup copied `NODE_ENV=development` into `.env`. Rebuilding `352603c` with `NODE_ENV=production` yielded **76.55 kB** of compressed entry JavaScript, **17.84 kB** of compressed entry CSS and **1,230.25 KiB** across 65 precache entries. Use those numbers for production comparisons. The 83.85 kB observation above explains what someone following the old setup would have seen.

In cold Chromium contexts with the service worker blocked, the original grid requested 36 Pokémon images (38,693 transferred bytes) at 1440×900 and 18 (19,656 bytes) at 390×844. The original desktop list requested 16 (17,108 bytes). The original grid used small sprites. The new grid normally requests larger illustrations, so fewer requests can still transfer more data. The measurements count PokéAPI Pokémon sprite URLs through the first network-idle period. They exclude the app, fonts, catalog data and unrelated images.

### Observations during integration

- **Search:** In local production previews of `352603c` and `3d14861`, the median time from an input event to a frame with only the correct card fell from 320 ms to 122.5 ms. The browser alternated `pikachu` and `bulbasaur` after loading the live catalog, discarded one warm-up pair and timed ten queries per build. Observed ranges were 312–332 ms and 109–133 ms. The configured delay changed from 300 to 100 ms. These are local observations; connection and device speed still affect first load.
- **Screen space:** `fe186b8` showed eight complete cards at 1440×900 and four at 390×844. At 320px, Team and Compare still have visible labels and their own 44px-high targets. The onboarding dialog is optional. The offline-ready message can briefly cover part of the lower row.
- **Image cost:** With `3d14861`, the first screen requested 12 desktop and eight phone images. They transferred 2,018,903 and 1,342,663 bytes respectively with illustrations. With Save-Data enabled the same screens transferred 13,505 and 9,400 bytes. The compact choice also applies to reported 3G or slower connections and a reduced-data media preference. Browsers without those signals use illustrations by default.
- **Accessibility:** Earlier scans identified five desktop and four mobile violation categories. On `fe186b8`, desktop dark and light and phone light catalog scans were clear. On `ec2f79f`, checks of export, import, moves, stats, details, the compact team sheet and the full builder returned no violations in either theme. The axe scans selected WCAG 2 A/AA, 2.1 A/AA and 2.2 AA tags. Results cover only the tested states.
- **Data and mechanics:** Tests cover a 50-team backup, stale records and ordered customized undo/redo. A real GraphQL session on `fe186b8` added Alolan Raichu, verified form 10100 in storage, removed URL state, reloaded and exported `Raichu-Alola`. The planner allows one variety per species. Learnsets show version availability; they cannot certify tournament legality. Coverage describes attacks against single types. The catch calculator displays an estimate.
- **Dependencies:** A clean installation of the updated lockfile reported zero findings for both full and production-only audits. The scoped transitive overrides and their removal criteria are documented in `CONTRIBUTING.md`. A clean audit covers the advisory database at the time of the check.

### How to verify a candidate

Use a clean checkout and Node 24 with npm 11. Leave `NODE_ENV` unset and use the public endpoint. No account or API key is needed.

```sh
npm ci
npx playwright install chromium
npm run format
npm run check
npm audit
npm audit --omit=dev
npx playwright test --workers=1 --retries=0 --reporter=list
npx playwright test --config=tests/live/playwright.config.ts --reporter=list
```

To limit local resource contention, set `VITEST_MAX_WORKERS=2` before `npm run check`. Set `PLAYWRIGHT_PORT` to an unused port to isolate the browser tests from an existing development server. Neither setting changes assertions, timeouts or coverage thresholds.

The first Playwright test command exercises repeatable scenarios with local fixtures. The last command starts a production preview on port 4178 and needs internet access. It uses disposable browser contexts and has no retries.

- [Offline and reconnect](../tests/live/catalog.spec.ts) checks both fonts, a full catalog, search, favorites and a team after removing URL state. It ages the cached catalog, reloads without a network, verifies a fresh response on reconnect, then opens and dismisses a detail view at phone width.
- [Image transfers](../tests/live/catalog-size.spec.ts) records layout and requests for both screen sizes with and without Save-Data, and requires every visible illustration to decode. The preference is simulated; the public image responses are real.
- [Regional identity](../tests/live/teams.spec.ts) checks the exact Raichu export described above.
- [Accessibility](../tests/live/accessibility.spec.ts) scans desktop and mobile catalogs, export, import, invalid input, moves, stats, details and both mobile team views in each theme. Violations fail the test. Use `--reporter=html` for screenshots, requests and axe results, including incomplete checks that need human review.

To verify the release manually, use a separate browser profile. Save an edited team and export a backup. Restore the backup in a second tab, then try editing the first tab: it should surface the conflict and preserve the restored collection. Check that import confirmation can be canceled without losing the draft. Navigate the grid using arrows, Home and End, then Tab to the independent actions. Confirm that Escape dismisses the topmost open control and returns focus to its trigger. Check both themes and a 320px viewport. Automated scans alone cannot establish screen-reader or physical-device usability.

## Limits and release checks

- **Browser storage:** Persistence requires Web Locks and local storage on HTTPS or localhost. Browsers can suppress exit warnings. Older clients can bypass the lock. Back up before switching versions; keep any draft before reloading a stale tab. JSON restore is capped at 2,000,000 characters. Retained legacy and recovery records consume local storage. Automatic repair covers only the case where dropping one trailing character produces a supported record.
- **Game data:** The planner supports 57 regional varieties and one form of each species per roster. It identifies unsupported varieties. Availability comes from PokéAPI version groups; transfer rules and competition restrictions require a separate check. A first visit needs a working service. An incomplete initial response has no older local catalog to fall back to.
- **Scope of verification:** Tests cover Chromium at simulated viewport sizes. An axe pass does not certify WCAG conformance. Test with assistive technology and on physical phones before making broader claims. Local production previews do not verify host redirects, headers or service worker upgrades on the deployed origin.
- **Deployment:** Require a successful hosting preview for the reviewed revision. Check `/`, `/pokemon/25`, an unknown URL, an existing local team, offline reload and reconnection in a disposable profile. Preserve the original records and pause edits if a rollback is needed. Older builds may not understand regional customizations.

## Priorities and references

Protect existing data and fix incorrect answers before shipping visual changes. Independently verify user journeys from search to detail and team export, including a failed upstream request. Review the integrated interface after the individual changes pass. Retain fixtures for repeatable checks and use live data separately to detect API drift.

The [official Pokédex](https://www.pokemon.com/us/pokedex) demonstrates advanced filtering and recovery when nothing matches. [Pokémon Database](https://pokemondb.net/pokedex/all) and [Showdown](https://dex.pokemonshowdown.com/pokemon) expose sortable stats for rapid comparisons. Follow [WAI button interaction](https://www.w3.org/WAI/ARIA/apg/patterns/button/) and [modal dialog guidance](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) for action keys and focus restoration. Verify data against the configured [PokéAPI GraphQL endpoint](https://graphql.pokeapi.co/v1beta2).
