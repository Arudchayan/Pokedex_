import { env } from './config/env';

/** GraphQL endpoint — single source of truth is `env.pokeapiUrl`. */
export const POKEAPI_GRAPHQL_URL = env.pokeapiUrl;
export const POKEMON_PER_PAGE = env.pokemonPerPage;
export const MAX_POKEMON_ID = 1025;
export const CATALOG_SNAPSHOT_DATE = '2026-12-26';

/** Legal range for a Pokémon base stat (HP/Attack/Defense/Sp. Atk/Sp. Def/Speed). */
export const MIN_STAT_VALUE = 0;
export const MAX_STAT_VALUE = 255;

// Timeout constants (in milliseconds)
export const TIMEOUT_DELAYS = {
  BATTLE_TEAM_GENERATION: 8000, // 8 seconds for battle team generation timeout
  DELETE_CONFIRMATION: 3000, // 3 seconds for delete confirmation auto-hide
  STATUS_MESSAGE: 2000, // 2 seconds for status message display (copy, share, etc.)
} as const;

// UI Constants
export const UI_CONSTANTS = {
  MAX_TRAINER_NAME_LENGTH: 12,
  TRAINER_ID_MIN: 0,
  TRAINER_ID_MAX: 99999,
  TRAINER_ID_PADDING: 5,
  DEFAULT_MONEY: 999999,
  CANVAS_SCALE: 2, // For high-resolution image generation
  MAX_TEAM_SIZE: 12, // Maximum team size for URL compression
  MAX_SAVED_TEAMS: 50, // Limit number of saved teams to prevent DoS
} as const;

export const SAVED_TEAMS_FULL_MESSAGE = `All ${UI_CONSTANTS.MAX_SAVED_TEAMS} saved team slots are full. Export a backup with Download JSON in Data Management, then delete a team in Saved Teams to free a slot.`;

// Animation & Transition Constants
export const ANIMATION_DURATIONS = {
  SHORT: 150,
  MEDIUM: 300,
  LONG: 500,
} as const;

export const DEFAULT_POKEDEX = 'national' as const;

export const POKEDEX_OPTIONS = [
  { value: DEFAULT_POKEDEX, label: 'National Dex' },
  { value: 'kanto', label: 'Kanto' },
  { value: 'original-johto', label: 'Johto' },
  { value: 'hoenn', label: 'Hoenn' },
  { value: 'original-sinnoh', label: 'Sinnoh' },
  { value: 'original-unova', label: 'Unova' },
  { value: 'kalos-central', label: 'Kalos' },
  { value: 'original-alola', label: 'Alola' },
  { value: 'galar', label: 'Galar' },
  { value: 'hisui', label: 'Hisui' },
  { value: 'paldea', label: 'Paldea' },
] as const;

export type PokedexId = (typeof POKEDEX_OPTIONS)[number]['value'];

export const GENERATIONS: { [key: string]: { range: [number, number] } } = {
  'Generation I': { range: [1, 151] },
  'Generation II': { range: [152, 251] },
  'Generation III': { range: [252, 386] },
  'Generation IV': { range: [387, 493] },
  'Generation V': { range: [494, 649] },
  'Generation VI': { range: [650, 721] },
  'Generation VII': { range: [722, 809] },
  'Generation VIII': { range: [810, 905] },
  'Generation IX': { range: [906, MAX_POKEMON_ID] },
};

/**
 * Type chip fills with a text colour that keeps the label at or above 4.5:1.
 * Light fills take black text; dark fills keep white. Covered by TypeChipContrast.test.tsx.
 */
export const TYPE_COLORS: { [key: string]: string } = {
  normal: 'bg-gray-400 text-black',
  fire: 'bg-red-500 text-black',
  water: 'bg-blue-500 text-black',
  electric: 'bg-yellow-400 text-black',
  grass: 'bg-green-500 text-black',
  ice: 'bg-cyan-300 text-black',
  fighting: 'bg-orange-700 text-white',
  poison: 'bg-purple-600 text-white',
  ground: 'bg-yellow-600 text-black',
  flying: 'bg-indigo-400 text-black',
  psychic: 'bg-pink-500 text-black',
  bug: 'bg-lime-500 text-black',
  rock: 'bg-stone-500 text-white',
  ghost: 'bg-violet-700 text-white',
  dragon: 'bg-indigo-700 text-white',
  dark: 'bg-gray-700 text-white',
  steel: 'bg-slate-500 text-white',
  fairy: 'bg-pink-300 text-black',
};

export const TYPE_COLORS_HEX: { [key: string]: string } = {
  normal: '#A8A878',
  fire: '#F08030',
  water: '#6890F0',
  electric: '#F8D030',
  grass: '#78C850',
  ice: '#98D8D8',
  fighting: '#C03028',
  poison: '#A040A0',
  ground: '#E0C068',
  flying: '#A890F0',
  psychic: '#F85888',
  bug: '#A8B820',
  rock: '#B8A038',
  ghost: '#705898',
  dragon: '#7038F8',
  dark: '#705848',
  steel: '#B8B8D0',
  fairy: '#EE99AC',
};

export const STAT_COLORS: { [key: string]: { bar: string; bg: string } } = {
  hp: { bar: 'bg-red-500', bg: 'bg-red-500/20' },
  attack: { bar: 'bg-orange-500', bg: 'bg-orange-500/20' },
  defense: { bar: 'bg-yellow-500', bg: 'bg-yellow-500/20' },
  'special-attack': { bar: 'bg-blue-500', bg: 'bg-blue-500/20' },
  'special-defense': { bar: 'bg-green-500', bg: 'bg-green-500/20' },
  speed: { bar: 'bg-pink-500', bg: 'bg-pink-500/20' },
};

export const ACCENT_COLORS = {
  cyan: {
    300: '103, 232, 249',
    400: '34, 211, 238',
    500: '6, 182, 212',
    600: '8, 145, 178',
  },
  emerald: {
    300: '110, 231, 183',
    400: '52, 211, 153',
    500: '16, 185, 129',
    600: '5, 150, 105',
  },
  violet: {
    300: '196, 181, 253',
    400: '167, 139, 250',
    500: '139, 92, 246',
    600: '124, 58, 237',
  },
  amber: {
    300: '252, 211, 77',
    400: '251, 191, 36',
    500: '245, 158, 11',
    600: '217, 119, 6',
  },
  rose: {
    300: '253, 164, 175',
    400: '251, 113, 133',
    500: '244, 63, 94',
    600: '225, 29, 72',
  },
  blue: {
    300: '147, 197, 253',
    400: '96, 165, 250',
    500: '59, 130, 246',
    600: '37, 99, 235',
  },
  // Cyberpunk Neon Colors
  neonPink: {
    300: '255, 119, 255',
    400: '255, 0, 255',
    500: '236, 0, 204',
    600: '180, 0, 158',
  },
  neonCyan: {
    300: '0, 255, 255',
    400: '0, 230, 255',
    500: '0, 200, 255',
    600: '0, 160, 220',
  },
  neonYellow: {
    300: '255, 255, 102',
    400: '255, 255, 0',
    500: '230, 230, 0',
    600: '200, 200, 0',
  },
  neonGreen: {
    300: '57, 255, 20',
    400: '0, 255, 65',
    500: '0, 220, 60',
    600: '0, 180, 50',
  },
  neonOrange: {
    300: '255, 165, 0',
    400: '255, 140, 0',
    500: '255, 100, 0',
    600: '220, 80, 0',
  },
  neonPurple: {
    300: '200, 80, 255',
    400: '170, 0, 255',
    500: '138, 43, 226',
    600: '110, 0, 200',
  },
} as const;

export type AccentColor = keyof typeof ACCENT_COLORS;

/** @deprecated Prefer importing from `domain/typeEffectiveness` or `domain/typeRelations`. */
export { TYPE_RELATIONS } from './domain/typeRelations';

export const EXPANDED_GAMES = {
  'pokemon-colosseum': {
    name: 'Pokémon Colosseum',
    generation: 3,
    hasShadowMoves: true,
    hasRegionalDex: false,
    spriteKey: 'Colosseum',
  },
  'pokemon-xd': {
    name: 'Pokémon XD: Gale of Darkness',
    generation: 3,
    hasShadowMoves: true,
    hasRegionalDex: false,
    spriteKey: 'XD',
  },
  'pokemon-stadium': {
    name: 'Pokémon Stadium',
    generation: 1,
    hasShadowMoves: false,
    hasRegionalDex: false,
    spriteKey: 'Stadium',
  },
  'legends-arceus': {
    name: 'Pokémon Legends: Arceus',
    generation: 8,
    hasShadowMoves: false,
    hasRegionalDex: true,
    spriteKey: 'Hisui',
  },
} as const;

export const NATURES: { [key: string]: { up?: string; down?: string } } = {
  Hardy: {},
  Lonely: { up: 'attack', down: 'defense' },
  Brave: { up: 'attack', down: 'speed' },
  Adamant: { up: 'attack', down: 'special-attack' },
  Naughty: { up: 'attack', down: 'special-defense' },
  Bold: { up: 'defense', down: 'attack' },
  Docile: {},
  Relaxed: { up: 'defense', down: 'speed' },
  Impish: { up: 'defense', down: 'special-attack' },
  Lax: { up: 'defense', down: 'special-defense' },
  Timid: { up: 'speed', down: 'attack' },
  Hasty: { up: 'speed', down: 'defense' },
  Serious: {},
  Jolly: { up: 'speed', down: 'special-attack' },
  Naive: { up: 'speed', down: 'special-defense' },
  Modest: { up: 'special-attack', down: 'attack' },
  Mild: { up: 'special-attack', down: 'defense' },
  Quiet: { up: 'special-attack', down: 'speed' },
  Bashful: {},
  Rash: { up: 'special-attack', down: 'special-defense' },
  Calm: { up: 'special-defense', down: 'attack' },
  Gentle: { up: 'special-defense', down: 'defense' },
  Sassy: { up: 'special-defense', down: 'speed' },
  Careful: { up: 'special-defense', down: 'special-attack' },
  Quirky: {},
};

export const BATTLE_ITEMS = [
  { name: 'None', multiplier: 1 },
  { name: 'Life Orb', multiplier: 1.3 },
  { name: 'Choice Band', multiplier: 1.5 }, // Applies to Attack
  { name: 'Choice Specs', multiplier: 1.5 }, // Applies to Sp. Atk
  { name: 'Expert Belt', multiplier: 1.2 }, // Only super effective
  { name: 'Muscle Band', multiplier: 1.1 }, // Physical
  { name: 'Wise Glasses', multiplier: 1.1 }, // Special
];
