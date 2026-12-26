# Field guide release criteria

Reference commit: `352603c`. Tests run on Windows with Node 24.19.0, npm 11.17.0 and Playwright Chromium. Use `npm ci` and the locked browser version. The product is a client-side reference and team planner for National Dex entries 1–1025. Local teams, shared URLs, saved preferences, the three theme styles, tools and optional tours must survive the changes.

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

## Priorities and references

Protect existing data and fix incorrect answers before shipping visual changes. Independently verify user journeys from search to detail and team export, including a failed upstream request. Review the integrated interface after the individual changes pass. Retain fixtures for repeatable checks and use live data separately to detect API drift.

The [official Pokédex](https://www.pokemon.com/us/pokedex) demonstrates advanced filtering and recovery when nothing matches. [Pokémon Database](https://pokemondb.net/pokedex/all) and [Showdown](https://dex.pokemonshowdown.com/pokemon) expose sortable stats for rapid comparisons. Follow [WAI button interaction](https://www.w3.org/WAI/ARIA/apg/patterns/button/) and [modal dialog guidance](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) for action keys and focus restoration. Verify data against the configured [PokéAPI GraphQL endpoint](https://graphql.pokeapi.co/v1beta2).
