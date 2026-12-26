# Field guide release criteria

Reference commit: `352603c`. Tests run on Windows with Node 24.19.0, npm 11.17.0 and Playwright Chromium. Use `npm ci` and the locked browser version. The product is a client-side reference and team planner for National Dex entries 1–1025. Local teams, shared URLs, saved preferences, the three theme styles, tools and optional tours must survive the changes.

## Before and after

**51 → 100 out of 100 on the original acceptance checklist.** This score measures the specific capabilities below. Larger image transfers, lint warnings, incomplete automated contrast checks and untested physical devices remain limitations. A production rollout also requires passing release checks on the host.

- **Desktop, 1440×900:** [original](../assets/screenshots/before-1440.png) · [field guide](../assets/screenshots/home.png) · [light theme](../assets/screenshots/light.png). The first card moved from y=859 to y=260. Eight cards fit entirely on screen, up from zero.
- **Phone, 390×844:** [original](../assets/screenshots/before-390.png) · [field guide](../assets/screenshots/home-390.png). The first card moved from y=333 to y=282. Four complete cards fit, up from two. The team shortcut moved into the header.
- **Other widths:** [320×844](../assets/screenshots/home-320.png) · [1024×700](../assets/screenshots/home-1024.png). The catalog fits four and three complete cards respectively. No horizontal page overflow occurred at any of the four widths. The browser tests switch between Scroll and Pages with 1,025 favorites.
- **Team planning:** [edited roster](../assets/screenshots/team-builder.png) · [stat editor](../assets/screenshots/stats.png) · [recovery screen](../assets/screenshots/recovery.png). In a disposable browser profile, importing Galarian Weezing, saving the editor, removing URL state and reloading kept `Ability: Neutralizing Gas`. Appending `!` to the stored record paused writes. The original download and retained copy both matched the damaged text. Repair restored the exact export.

The new screenshots use a local production build of the combined application and tests from [#164](https://github.com/Arudchayan/Pokedex_/pull/164) and live data. The service worker was blocked for the layout captures to avoid offline-ready notifications. The separate offline tests require an active service worker.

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

### Before and after by dimension

1. **Discovery, 5 → 10.** The [catalog scenarios](../tests/e2e/filters-layout.spec.ts) cover a fresh visit, padded numbers, favorites, clearing filters and result counts. The live test searches for `Mr. Mime` and `#0025`. The delay is 100 ms.
2. **Design and layout, 4 → 10.** The linked captures show the extra desktop rows, persistent mobile actions, consistent light and dark surfaces and direct access to results. The production worker test checks that both local fonts are cached.
3. **Accessibility, 6 → 10.** Keyboard card actions, filtered detail navigation, touch movement and nested overlay behavior have browser coverage. [Notification tests](../src/test/components/ToastFocus.test.tsx) check paused expiry, focus restoration and stacked alerts.
4. **Team planning, 6 → 10.** The [editor tests](../src/components/team/TeamMemberEditor.test.tsx) distinguish incompatible moves from unavailable learnset data. The [tablet view](../assets/screenshots/home-1024.png) shows the action layout at the narrow sidebar breakpoint.
5. **User data, 4 → 10.** [Persistence tests](../src/test/store/teamPersistence.test.ts) cover corrupt records, legacy data, quota errors, shared links and competing writes. [Backup tests](../src/test/components/DataManagement.test.tsx) round-trip 50 six-member teams. A full collection refuses a new save until the user frees a slot.
6. **Mechanics, 5 → 10.** Regression cases cover ability identifiers, immunities and move power, Timer Ball turns, eligible wormholes, ordinary and Brilliant encounters and [independent Generation IX rolls](../src/utils/shinyOddsUtils.test.ts). The [type chart](../assets/screenshots/type-chart.png) has a browser assertion for each of 324 matchups.
7. **Data reliability, 5 → 10.** [Recovery scenarios](../src/test/CatalogRecovery.test.tsx) exercise reversed request order and retry. [Service tests](../src/services/pokeapiService.catalog.test.ts) check shared regional lookups, expired catalogs, encounter failures and sparse item IDs above 1,000.
8. **Performance, 6 → 10.** [The shared index](../src/components/dex/ReferenceDex.tsx) limits each of the three secondary catalogs to 50 rows. Fonts load locally. The criteria do not award points for smaller image transfers; see the bandwidth regression below.
9. **Dependency safety, 4 → 10.** A clean locked install and both audit scopes returned zero findings. Keep monitoring transitive dependencies.
10. **Engineering confidence, 6 → 10.** Search and exact exports run with deterministic data. CI executes all unit tests with per-file gates for the three modules under `src/domain`. Setup now uses the locked toolchain with the public endpoint and no development-mode override. Browser checks run with zero retries.

### Verification record

The [integrated CI run](https://github.com/Arudchayan/Pokedex_/actions/runs/51961923069) at `e021109b` and [the run with the final accessibility corrections](https://github.com/Arudchayan/Pokedex_/actions/runs/51962249569) at `373770c` each passed 1,000 tests in 151 files, all 98 Chromium checks and the production build. Lint reported 119 warnings and no errors, down from 143 warnings. Coverage for the three domain modules was 96.58% statements, 91.81% branches, 100% functions and 97.14% lines. The per-file thresholds are 95%, 85%, 100% and 95% respectively. These percentages do not cover the entire application.

The final live production run used one Chromium worker, ten cases and no retries. It exercised the real data service, decoded images, cached fonts, offline and reconnect behavior, restored exports, and 20 axe scans. The example screens and the measurements below came from local production builds. CI does not depend on the availability of the live service.

Earlier Windows runs during overlapping work had timeouts under the existing five-second limit. `dba77b8` passed 917 of 918 tests, missing a filter ID case. `9985018` passed 963 of 967, with timeouts in header focus, editor dismissal, walkthrough resume and a saved-team quota case. A separate failure on the first version of [#203](https://github.com/Arudchayan/Pokedex_/pull/203) exposed a stale test setup: a full collection now rejects additions before writing. The quota test starts at 49 teams, exercises the final writable slot and verifies retry. Separate cases check a full collection and two saves competing for the last slot.

### Production comparison

The original setup copied `NODE_ENV=development` into `.env`. Rebuilding `352603c` with `NODE_ENV=production` yielded **76.55 kB** of compressed entry JavaScript, **17.84 kB** of compressed entry CSS and **1,230.25 KiB** across 65 precache entries. Use those numbers for production comparisons. The 83.85 kB observation above explains what someone following the old setup would have seen.

In cold Chromium contexts with the service worker blocked, the original grid requested 36 Pokémon images (38,693 transferred bytes) at 1440×900 and 18 (19,656 bytes) at 390×844. The original desktop list requested 16 (17,108 bytes). The original grid used small sprites. The new grid normally requests larger illustrations, so fewer requests can still transfer more data. The measurements count PokéAPI Pokémon sprite URLs through the first network-idle period. They exclude the app, fonts, catalog data and unrelated images.

The combined build grew to **83.15 kB** of compressed entry JavaScript (+6.60 kB), **21.66 kB** of compressed entry CSS (+3.82 kB) and **1,262.78 KiB** across 72 precache entries (+32.53 KiB). These counts exclude runtime caches. The worker now stores up to 60 illustrations separately from the 800 compact sprites and item images.

### Observations during integration

- **Upgrade:** A disposable Chromium profile opened the production build of `352603c`, activated its worker, favorited Bulbasaur and added it to the team. With the query string removed, a local server switched to the candidate assets. Calling the service worker registration's `update()` triggered the old app's Refresh prompt. Accepting it loaded the new interface. Both the upgrade and a subsequent offline reload retained the full catalog, favorite and team member.
- **Touch:** At 320×568, a Chromium mobile context with touch enabled tapped Add on three cards in sequence. A single fully visible notification remained after each action. Removing Venusaur in the compact team view, dismissing the alert and opening the full planner left the expected two members.
- **Capacity:** A browser restored 50 six-member teams. The saved team and Showdown import controls explained the limit and blocked a 51st entry. All saved records matched the downloaded backup. After deleting one team, reopening Data Management recovered the draft and its name. Saving that draft and reloading retained the new entry and the other 49 original records.
- **Search:** In local production previews of `352603c` and `3d14861`, the median time from an input event to a frame with only the correct card fell from 320 ms to 122.5 ms. The browser alternated `pikachu` and `bulbasaur` after loading the live catalog, discarded one warm-up pair and timed ten queries per build. Observed ranges were 312–332 ms and 109–133 ms. The configured delay changed from 300 to 100 ms. These are local observations; connection and device speed still affect first load.
- **Screen space:** `fe186b8` showed eight complete cards at 1440×900 and four at 390×844. At 320px, Team and Compare still have visible labels and their own 44px-high targets. The onboarding dialog is optional. The offline-ready message can briefly cover part of the lower row.
- **Image cost:** The final production preview requested 12 desktop and eight phone images. They transferred 2,018,847 and 1,342,586 bytes respectively with illustrations. With Save-Data enabled the same screens transferred 13,548 and 9,393 bytes. The compact choice also applies to reported 3G or slower connections and a reduced-data media preference. Browsers without those signals use illustrations by default.
- **Accessibility:** Earlier scans identified five desktop and four mobile violation categories. The final live suite reported zero axe violations in 20 state/theme combinations. Inspection of incomplete checks led to [#207](https://github.com/Arudchayan/Pokedex_/pull/207): reference the Tools menu only when mounted, and give six calculated stat totals named output elements. Both ARIA checks cleared. Contrast remained inconclusive in seven scans, involving the catalog, mobile detail and move editor. A separate calculation using relative luminance and the sRGB color mixes in `entries.css` found a minimum of 8.14:1 across the 18 type badges in both themes and 6.48:1 for ordinary action text. That calculation excludes image overlap, transient states and compositing. The axe scans selected WCAG 2 A/AA, 2.1 A/AA and 2.2 AA tags.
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
- [Artwork caching](../tests/live/artwork.spec.ts) checks that the worker stores successful CORS responses and can display current and legacy images without an HTTP cache or a network connection. The separate artwork cache holds up to 60 images for 30 days. Compact sprites retain their own 800-entry limit.
- [Image transfers](../tests/live/catalog-size.spec.ts) records layout and requests for both screen sizes with and without Save-Data, and requires every visible illustration to decode. The preference is simulated; the public image responses are real.
- [Regional identity and recovery](../tests/live/teams.spec.ts) checks the exact Raichu export and the Weezing recovery exercise above.
- [Accessibility](../tests/live/accessibility.spec.ts) scans desktop and mobile catalogs, export, import, invalid input, moves, stats, details and both mobile team views in each theme. Violations fail the test. Use `--reporter=html` for screenshots, requests and axe results, including incomplete checks that need human review.

To verify the release manually, use a separate browser profile. Save an edited team and export a backup. Restore the backup in a second tab, then try editing the first tab: it should surface the conflict and preserve the restored collection. Check that import confirmation can be canceled without losing the draft. Navigate the grid using arrows, Home and End, then Tab to the independent actions. Confirm that Escape dismisses the topmost open control and returns focus to its trigger. Check both themes and a 320px viewport. Automated scans alone cannot establish screen-reader or physical-device usability.

## Limits and release checks

- **Browser storage:** Persistence requires Web Locks and local storage on HTTPS or localhost. Browsers can suppress exit warnings. Older clients can bypass the lock. Back up before switching versions. Team names and Showdown import drafts in Data Management survive switching dialogs in the same page, but a reload discards drafts. JSON restore is capped at 2,000,000 characters. Retained legacy and recovery records consume local storage. The repair option covers only the case where dropping one trailing character produces a supported record.
- **Game data:** The planner supports 57 regional varieties and one form of each species per roster. It identifies unsupported varieties. Availability comes from PokéAPI version groups; transfer rules and competition restrictions require a separate check. A first visit needs a working service. An incomplete initial response has no older local catalog to fall back to.
- **Scope of verification:** Tests cover Chromium at simulated viewport sizes. An axe pass does not certify WCAG conformance. Test with assistive technology and on physical phones before making broader claims. Local production previews do not verify host redirects, headers or service worker upgrades on the deployed origin.
- **Deployment:** Require a successful hosting preview for the reviewed revision. Check `/`, `/pokemon/25`, an unknown URL, an existing local team, offline reload and reconnection in a disposable profile. Preserve the original records and pause edits if a rollback is needed. Older builds may not understand regional customizations.

## Priorities and references

Protect existing data and fix incorrect answers before shipping visual changes. Independently verify user journeys from search to detail and team export, including a failed upstream request. Review the integrated interface after the individual changes pass. Retain fixtures for repeatable checks and use live data separately to detect API drift.

The [official Pokédex](https://www.pokemon.com/us/pokedex) demonstrates advanced filtering and recovery when nothing matches. [Pokémon Database](https://pokemondb.net/pokedex/all) and [Showdown](https://dex.pokemonshowdown.com/pokemon) expose sortable stats for rapid comparisons. Follow [WAI button interaction](https://www.w3.org/WAI/ARIA/apg/patterns/button/) and [modal dialog guidance](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) for action keys and focus restoration. Verify data against the configured [PokéAPI GraphQL endpoint](https://graphql.pokeapi.co/v1beta2).
