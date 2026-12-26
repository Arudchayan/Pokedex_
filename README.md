# Pokédex

[![React](https://img.shields.io/badge/React-19-blue?logo=react)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8-purple?logo=vite)](https://vite.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-blue?logo=typescript)](https://www.typescriptlang.org/)
[![PWA](https://img.shields.io/badge/PWA-Ready-green?logo=pwa)](https://web.dev/progressive-web-apps/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

Look up the first 1,025 National Dex entries, compare stats and plan a team. Search by a printed name such as `Mr. Mime` or a Dex number such as `#0025`. Press `/` to jump to search.

If PokéAPI is unavailable on your first visit, choose **Browse backup catalog** for a dated copy. **Refresh live catalog** checks for updates without reloading the page. Some details still need PokéAPI.

Open **Tools → Keyboard Shortcuts** to disable global character shortcuts or turn them back on. For smaller image downloads, choose **List View**. The browser remembers these preferences when local storage is available.

Grid cards and profiles show animated GIF sprites. Use the pause button in either header to switch both to still illustrations. Use **Sprite Style** in a profile to see artwork from another generation.

Three random Pokémon walk along the bottom of the screen on a first visit. You can tap through them. Open **Tools → Pokémon Walkers** to turn them off, choose a roster or move them **Above catalog**. Existing walker settings take precedence. With **Interactive** on, drag a walker, tap it and tap a destination, or use the arrow keys and Enter. Escape cancels the move.

The GIF button also pauses roster previews. Walkers have their own on/off switch. Reduced motion, reduced data, Save-Data and connections reported as 3G or slower pause both kinds of motion.

[Live site](https://pokedex.arudchayan.com/) · [Release checks and measurements](docs/field-guide.md)

![Home View](assets/screenshots/home.png)

## Features

### Core Pokédex

- **Search & Filter**: Find Pokémon by name, ID, type, generation, or base stat total
- **Species profiles**: Inspect stats, abilities, moves and evolution routes. Select an evolution item for details. Game labels are examples.
- **Shiny Sprites**: Toggle shiny mode globally with `Shift + S`
- **Display options**: Switch between animated sprites, still illustrations and stat rows, then scroll continuously or browse by page
- **Audio**: Authentic Pokémon cries from PokeAPI (toggleable)
- **Favorites**: Star Pokémon to save them locally and filter the catalog to just your favorites
- **Comparison**: Compare up to four Pokémon side by side. **Share Comparison** copies only the species in that comparison.

![Pokemon Details](assets/screenshots/details.png)

### Team Builder

- **6-Pokémon Teams**: Drag & drop interface for building teams
- **Regional forms**: Keep supported varieties through editing, backup, shared links and Showdown export
- **Moves**: Filter learnsets by game and check which selected moves are unavailable there. Other legality rules may apply.
- **Type coverage**: The offensive matrix counts teammates. The move summary counts attacks. Choose **Edit moves** to replace a type estimate with selected moves.
- **Stats Radar**: Visualize average team stats
- **Import/Export**: Share teams in Showdown format via clipboard
- **Team analytics**: Check shared weaknesses, speed and expected entry hazard effects with the selected ability and held item
- **Saved teams**: Search the whole library by team name or species. Export a trainer card in either orientation.

![Team Builder](assets/screenshots/team-builder.png)

### Back up and recover teams

Use **Tools → Data Management → Download JSON** to save a copy of your collection. The library holds 50 teams. At capacity, back up the collection and delete a team in **Saved Teams** before adding another. Data Management keeps a Showdown import draft while you switch dialogs in the same tab. Reloading clears it. Copy text from Team Export and any pasted backup JSON before closing those dialogs.

If the app cannot read your saved data, download the original on the recovery screen. Repair is available when one extra trailing character is the problem. Repair and reset both require a verified local copy of the original. Avoid clearing site data while recovering a collection.

If a different tab changes your collection, copy any drafts and export your current work before reloading. Anyone with a team link can read its contents. If the team exceeds the link size limit, use a JSON backup instead.

### Damage Calculator

- **Damage estimates**: Check 16 damage rolls with supported modifiers. Moves with variable or placeholder power may be unavailable.
- **Customization**: Adjust EVs (0-252), IVs (0-31), natures, and held items
- **Move Selection**: Choose from actual move pools
- **Damage Ranges**: Visual health bar showing expected damage
- **Type Chart**: Interactive weakness/resistance calculator

### Daily Games

Test your knowledge with "dle" style challenges:

- **Pokédle**: Guess by type, stats, and color
- **Who's That Pokémon?**: Classic silhouette game
- **CryDle**: Identify by cry
- **FlavorDle**: Guess from Pokédex entries
- **StatDle**: Identify by base stats
- **MoveDle/ItemDle**: Expert challenges

![Game Hub](assets/screenshots/games.png)

### Reference Data

- **Type Chart**: Full type effectiveness matrix
- **Move Dex**: Searchable move database with power, accuracy, and effects
- **Ability Dex**: Complete ability descriptions
- **Item Dex**: All items with effects
- **Nature Chart**: Stat modifiers at a glance

![Type Chart](assets/screenshots/type-chart.png)

## Tech Stack

- **Framework**: React 19 with Vite 8
- **Language**: TypeScript 5.8
- **Styling**: Tailwind CSS 3.4
- **State**: Zustand + React Query
- **Data**: PokeAPI GraphQL endpoint
- **Storage**: IndexedDB for the catalog, local storage for teams and preferences, and Cache Storage for offline assets
- **Testing**: Vitest + Playwright
- **PWA**: Offline support with vite-plugin-pwa

## Getting Started

### Prerequisites

- Node.js 24.x (specified in `.node-version` and `.nvmrc`)
- npm 11.x

### Installation

The app defaults to the public PokéAPI GraphQL endpoint (`https://graphql.pokeapi.co/v1beta2`).
No `.env` file or API key is required. To override defaults, copy `.env.example` to `.env`
in the project root and restart Vite. Leave `NODE_ENV` unset so builds use production mode.

```bash
# Clone the repository
git clone https://github.com/Arudchayan/Pokedex_.git
cd Pokedex_

# Install dependencies
npm ci

# Start dev server (http://localhost:3000)
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

### Available Scripts

```bash
npm run dev          # Start dev server
npm run build        # Build for production
npm run preview      # Preview production build
npm run test         # Run unit tests
npm run test:watch   # Run tests in watch mode
npm run typecheck    # TypeScript type checking
npm run check        # Types, lint, boundaries, unit tests with domain coverage, build
npm run codegen      # Generate GraphQL types
```

## Project Structure

```
src/
├── components/       # UI components
│   ├── base/        # Reusable primitives (Button, Card, Badge, etc.)
│   ├── pokemon/     # Pokémon-specific (PokemonCard, DetailView, etc.)
│   ├── team/        # Team builder components
│   └── games/       # Daily game implementations
├── hooks/           # Custom React hooks
├── services/        # API integration and business logic
├── store/           # Zustand state management
├── types/           # TypeScript definitions
├── utils/           # Helper functions
└── workers/         # Web Workers for filtering
```

## Performance

- **Web Workers**: Offloads filtering to background threads
- **Virtual Scrolling**: Renders the current view and nearby rows
- **Reduced data**: Uses compact sprites when the browser reports Save-Data, a reduced-data preference or a 3G or slower connection
- **Code Splitting**: Modal-based lazy loading for tools and detail views
- **PWA Caching**: Reopen the catalog offline after a successful load and service worker activation. Uncached details and images still require a connection.
- **Memoization**: Optimized re-renders with React.memo and useMemo
- **IndexedDB**: Reuse the local catalog while checking for an update

## Accessibility

- **Keyboard Navigation**: Use arrow keys in the catalog and Tab for independent actions on a card.
- **Focus Management**: Dialogs contain keyboard focus and return it when dismissed.
- **Checks**: The [production smoke suite](tests/live) scans selected workflows with axe in light and dark themes. Manual assistive technology testing is still needed.
- **Reduced Motion**: Respects `prefers-reduced-motion`

## Keyboard Shortcuts

| Key          | Action               |
| ------------ | -------------------- |
| `/`          | Focus search         |
| `Shift + S`  | Toggle shiny mode    |
| `Shift + T`  | Toggle theme         |
| `Escape`     | Close modal          |
| `Arrow Keys` | Navigate detail view |

## Browser Support

Browser automation runs in Chromium. Use an up-to-date browser for offline access and cross-tab saves. The [release review](docs/field-guide.md) records the devices and workflows tested.

Team persistence requires Web Locks and local storage on HTTPS or localhost. Individual preferences such as sprite playback use local storage separately.
Tabs serialize writes and check for changes before committing. If another tab wrote first,
copy any draft or export your data before reloading the latest version. Without Web Locks,
existing data stays readable and edits stay in memory; saves and restores are disabled.
While writes are pending the app requests a browser warning before leaving or reloading.
Browsers can suppress this warning, especially before user interaction or on mobile.
Accepted team links remain in the URL until the snapshot is saved.

## URL contract

The app is a single-page app with a deliberately small set of entry routes:

- `/` — home/list. `?search=<term>` applies the search term and `?dex=<dex>` selects a dex from the Dex control on a cold load. Supported dex values are `national`, `kanto`, `original-johto`, `hoenn`, `original-sinnoh`, `original-unova`, `kalos-central`, `original-alola`, `galar`, `hisui`, and `paldea`. Invalid or missing values are ignored.
- `/pokemon/<id>` — supported deep link for a Pokémon (IDs 1–1025). Vercel redirects to `/?pokemonPath=<id>`. Before the first render the app normalizes that marker or the original path to `/?pokemon=<id>`.
- Every other path is not an app route. Vercel returns a 404, and the service worker only serves the cached shell for `/` and valid `/pokemon/<id>` paths. Unknown paths are left to the network.

Existing query state such as `?pokemon=<id>`, `?compare=<ids>`, `?team=<ids>`, and `?team_data=<data>` continues to work alongside these entry routes.

## Deployment

Deploy to Vercel, Netlify, or any static host:

```bash
npm run build
# Upload the dist/ folder
```

Environment variables (optional):

```bash
# .env.local
# A custom endpoint must also be added to the CSP connect-src in index.html and vercel.json.
VITE_POKEAPI_GRAPHQL_URL=https://graphql.pokeapi.co/v1beta2
```

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/your-change`
3. Commit changes: `git commit -m 'Add feature'`
4. Push to branch: `git push origin feature/your-change`
5. Open a Pull Request

Run checks before submitting:

```bash
npm run lint
npm run format
npm run check
```

## License

[MIT License](LICENSE)

## Acknowledgments

- Pokémon data from [PokeAPI](https://pokeapi.co/)
- Animated sprites from the [PokéAPI sprite collection](https://github.com/PokeAPI/sprites), [Pokémon Showdown](https://play.pokemonshowdown.com/) and [the walker pack](https://github.com/Arudchayan/vscode-pokemon)
- Sprites and cries © The Pokémon Company
- Built with [React](https://react.dev/), [Vite](https://vitejs.dev/), and [Tailwind CSS](https://tailwindcss.com/)

---

**Note**: This is a fan project. Pokémon and all associated names are trademarks of Nintendo, Game Freak, and The Pokémon Company.
