# Pokédex

[![React](https://img.shields.io/badge/React-19-blue?logo=react)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-6.0-purple?logo=vite)](https://vitejs.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-blue?logo=typescript)](https://www.typescriptlang.org/)
[![PWA](https://img.shields.io/badge/PWA-Ready-green?logo=pwa)](https://web.dev/progressive-web-apps/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

A modern Pokédex web app with team building, damage calculator, mini-games, and complete reference data.

**[🔴 Live Demo](https://pokedex.arudchayan.com/)**

![Home View](assets/screenshots/home.png)

## Features

### Core Pokédex

- **Search & Filter**: Find Pokémon by name, ID, type, generation, or base stat total
- **Detailed Views**: Stats, abilities, evolution chains, flavor text, and move sets
- **Shiny Sprites**: Toggle shiny mode globally with `Shift + S`
- **3D Card Effects**: Interactive tilt and parallax on hover
- **Audio**: Authentic Pokémon cries from PokeAPI (toggleable)
- **Favorites**: Star Pokémon to save them locally
- **Comparison**: Compare up to 4 Pokémon side-by-side

![Pokemon Details](assets/screenshots/details.png)

### Team Builder

- **6-Pokémon Teams**: Drag & drop interface for building teams
- **Type Coverage Analysis**: See your team's strengths and weaknesses instantly
- **Stats Radar**: Visualize average team stats
- **Import/Export**: Share teams in Showdown format via clipboard
- **Team Analytics**: Identify common vulnerabilities and resistances

![Team Builder](assets/screenshots/team-builder.png)

### Damage Calculator

- **Advanced Damage Calculator**: Simulate battles with real stats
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
- **Storage**: IndexedDB via idb-keyval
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
- **Virtual Scrolling**: Renders only visible cards
- **Code Splitting**: Modal-based lazy loading for tools and detail views
- **PWA Caching**: Offline-first with service worker
- **Memoization**: Optimized re-renders with React.memo and useMemo
- **IndexedDB**: Fast local persistence

## Accessibility

- **Keyboard Navigation**: Full keyboard support with shortcuts
- **WCAG 2.1 AA**: High contrast ratios and semantic HTML
- **ARIA Labels**: Screen reader compatible
- **Focus Management**: Clear focus indicators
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

- Chrome/Edge 90+
- Firefox 88+
- Safari 14+
- Mobile browsers (iOS Safari, Chrome Android)

Team and preference persistence requires Web Locks and local storage on HTTPS or localhost.
Tabs serialize writes and check for changes before committing. If another tab wrote first,
copy any draft or export your data before reloading the latest version. Without Web Locks,
existing data stays readable and edits stay in memory; saves and restores are disabled.
While writes are pending the app requests a browser warning before leaving or reloading.
Browsers can suppress this warning, especially before user interaction or on mobile.
Accepted team links remain in the URL until the snapshot is saved.

## URL contract

The app is a single-page app with a deliberately small set of entry routes:

- `/` — home/list. `?search=<term>` applies the search term and `?dex=<dex>` selects a dex from the Dex control on a cold load. Supported dex values are `national`, `kanto`, `original-johto`, `hoenn`, `original-sinnoh`, `original-unova`, `kalos-central`, `original-alola`, `galar`, `hisui`, and `paldea`. Invalid or missing values are ignored.
- `/pokemon/<id>` — supported deep link for a Pokémon (ids 1–1025). Production redirects it to `/?pokemon=<id>`; dev, preview, and service-worker navigations normalize it client-side before the first render.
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
- Sprites and cries © The Pokémon Company
- Built with [React](https://react.dev/), [Vite](https://vitejs.dev/), and [Tailwind CSS](https://tailwindcss.com/)

---

**Note**: This is a fan project. Pokémon and all associated names are trademarks of Nintendo, Game Freak, and The Pokémon Company.
