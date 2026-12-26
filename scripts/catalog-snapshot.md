# Backup catalog

On a first visit, a failed [PokéAPI](https://pokeapi.co/) catalog request leaves **Retry** and **Browse backup catalog** available. Only the second button requests the dated file from this site. The copy includes the 1,025 rows used for search, stats, types, abilities and flavor text. Profiles, moves and other detail lookups can still be unavailable during an outage. The button also needs access to the site if the browser has never downloaded the file.

The snapshot stays separate from IndexedDB and the live query. A successful refresh or reconnect takes precedence. Automated live checks do not use the button.

To refresh, run `node scripts/catalog-snapshot.mjs YYYY-MM-DD` once with the capture date, or append the path to a saved response from [the same query](../src/graphql/fetchAllPokemon.graphql) with `limit: 1025`. The file contains one response row per line in Dex order. The script refuses to overwrite a capture. Update `CATALOG_SNAPSHOT_DATE`, run `npm test -- catalogSnapshot`, then exercise `tests/e2e/catalog-backup.spec.ts`. Review the data changes before retiring an older file.
