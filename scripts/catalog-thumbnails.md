# Catalog artwork

The grid uses 256-pixel WebP thumbnails of the [PokéAPI official artwork](https://github.com/PokeAPI/sprites/tree/d7b009d97244ac1454f6ef44ed808ad5b9f8edab/sprites/pokemon/other/official-artwork). Artwork belongs to its respective owners, including Nintendo, Creatures and GAME FREAK. The project's software license does not cover these illustrations.

The application build uses the checked-in files. It needs no image service, build-time downloads or Python environment. The list uses compact sprites, and that choice survives reloads when browser storage is available. Save-Data, reduced-data preferences and connection types through 3G also select sprites in grid view. Full artwork remains available in profiles.

For a deliberate refresh, install Pillow 13 and requests in an isolated Python environment. Set the source revision and a new version directory in `scripts/catalog-thumbnails.py`. Run `python scripts/catalog-thumbnails.py` from the repository. It skips existing files so an interrupted run can resume. Update the version in the card, worker and tests together. Inspect both regular and shiny variants before removing the previous version.

Run `npm run build`, then `npx playwright test --config=tests/live/playwright.config.ts catalog-size artwork --workers=1 --retries=0`. The first network-idle batch has a 256 KiB desktop and 128 KiB phone image budget. Compact mode has 32 KiB and 16 KiB budgets. Check that the precache excludes the thumbnail directory. Up to 180 recently requested thumbnails are cached separately from sprites and full artwork.
