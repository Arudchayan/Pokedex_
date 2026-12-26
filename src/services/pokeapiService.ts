import { get, set, del } from 'idb-keyval';
import {
  CATALOG_SNAPSHOT_DATE,
  MAX_POKEMON_ID,
  MAX_STAT_VALUE,
  POKEDEX_OPTIONS,
  TYPE_RELATIONS,
} from '../constants';
import {
  PokemonListItem,
  PokemonDetails,
  PokemonMove,
  PokemonForm,
  Item,
  PokemonEncounter,
} from '../types';
import { retryApiCall } from '../utils/errorHandler';
import {
  sanitizeString,
  validateSafeNumber,
  sanitizeUrl,
  isSafeString,
  isSafeNumber,
  isSafeUrl,
} from '../utils/securityUtils';
import { scheduleIdleTask } from '../utils/scheduler';
import { logger } from '../utils/logger';
import { queryPokeAPI } from './pokeapiClient';
import { evolutionMethods } from './evolutionMethods';
import fetchAllPokemonQuery from '../graphql/fetchAllPokemon.graphql?raw';
import getPokemonDetailsQuery from '../graphql/getPokemonDetails.graphql?raw';
import getPokemonMovesQuery from '../graphql/getPokemonMoves.graphql?raw';
import fetchMovesQuery from '../graphql/fetchMoves.graphql?raw';
import fetchItemsQuery from '../graphql/fetchItems.graphql?raw';
import fetchMoveDexQuery from '../graphql/fetchMoveDex.graphql?raw';
import fetchAbilityDexQuery from '../graphql/fetchAbilityDex.graphql?raw';
import fetchItemDexQuery from '../graphql/fetchItemDex.graphql?raw';
import getEncounterLocationsQuery from '../graphql/getEncounterLocations.graphql?raw';
import getRegionalDexQuery from '../graphql/getRegionalDex.graphql?raw';
import type {
  FetchAllPokemonQuery,
  FetchMovesQuery,
  FetchItemsQuery,
  FetchMoveDexQuery,
  FetchAbilityDexQuery,
  FetchItemDexQuery,
  GetEncounterLocationsQuery,
  GetPokemonDetailsQuery,
  GetPokemonMovesQuery,
  GetRegionalDexQuery,
} from '../graphql/generated';

const FLAVOR_TEXT_SANITIZATION_REGEX = /[\n\f]/g;
const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours
const CACHE_KEY = 'pokedex_master_list_v3';
const CACHE_TIMESTAMP_KEY = `${CACHE_KEY}_timestamp`;
const LEGACY_CATALOG_KEY = 'pokedex_master_list_v2';
const MOVES_CACHE_KEY = 'pokedex_moves';
const MOVES_CACHE_TIMESTAMP_KEY = 'pokedex_moves_timestamp';
// v2 invalidates pre-migration v1 caches that only held the 16 price-filtered items.
const ITEMS_CACHE_KEY = 'pokedex_items_v2';
const ITEMS_CACHE_TIMESTAMP_KEY = 'pokedex_items_v2_timestamp';

const getShowdownName = (name: string): string => {
  return name.toLowerCase().replace(/[.':\s-]/g, '');
};

const parseGenSprites = (
  spritesJson: string | any
): Record<string, { default: string; shiny?: string }> => {
  const genSprites: Record<string, { default: string; shiny?: string }> = {};

  try {
    const sprites = typeof spritesJson === 'string' ? JSON.parse(spritesJson) : spritesJson;
    if (!sprites || !sprites.versions) return genSprites;

    const versions = sprites.versions;

    // Helper to add if exists
    const addIfExist = (key: string, data: any) => {
      if (data && data.front_default) {
        const defaultUrl = sanitizeUrl(String(data.front_default));
        if (!defaultUrl) return;
        const shinyUrl = data.front_shiny ? sanitizeUrl(String(data.front_shiny)) : undefined;
        genSprites[key] = {
          default: defaultUrl,
          shiny: shinyUrl || undefined,
        };
      }
    };

    // Mapping relevant versions
    // Generation I
    if (versions['generation-i']) {
      addIfExist('Gen 1: Red/Blue', versions['generation-i']['red-blue']);
      addIfExist('Gen 1: Yellow', versions['generation-i']['yellow']);
    }
    // Generation II
    if (versions['generation-ii']) {
      addIfExist('Gen 2: Gold', versions['generation-ii']['gold']);
      addIfExist('Gen 2: Silver', versions['generation-ii']['silver']);
      addIfExist('Gen 2: Crystal', versions['generation-ii']['crystal']);
    }
    // Generation III
    if (versions['generation-iii']) {
      addIfExist('Gen 3: Ruby/Sapphire', versions['generation-iii']['ruby-sapphire']);
      addIfExist('Gen 3: Emerald', versions['generation-iii']['emerald']);
      addIfExist('Gen 3: FireRed/LeafGreen', versions['generation-iii']['firered-leafgreen']);
    }
    // Generation IV
    if (versions['generation-iv']) {
      addIfExist('Gen 4: Diamond/Pearl', versions['generation-iv']['diamond-pearl']);
      addIfExist('Gen 4: Platinum', versions['generation-iv']['platinum']);
      addIfExist('Gen 4: HeartGold/SoulSilver', versions['generation-iv']['heartgold-soulsilver']);
    }
    // Generation V
    if (versions['generation-v']) {
      addIfExist('Gen 5: Black/White', versions['generation-v']['black-white']);
    }
    // Generation VI
    if (versions['generation-vi']) {
      addIfExist('Gen 6: X/Y', versions['generation-vi']['x-y']);
      addIfExist(
        'Gen 6: OmegaRuby/AlphaSapphire',
        versions['generation-vi']['omegaruby-alphasapphire']
      );
    }
    // Generation VII
    if (versions['generation-vii']) {
      addIfExist('Gen 7: UltraSun/UltraMoon', versions['generation-vii']['ultra-sun-ultra-moon']);
    }

    // Add modern styles as "generations" too for consistency in selector
    if (sprites.other) {
      if (sprites.other['official-artwork']) {
        addIfExist('Official Artwork', sprites.other['official-artwork']);
      }
      if (sprites.other['home']) {
        addIfExist('HOME', sprites.other['home']);
      }
    }
  } catch (e) {
    console.warn('Failed to parse gen sprites', e);
  }

  return genSprites;
};

const extractSpriteUrls = (pokemonId: number, pokemonName: string) => {
  const genericOfficialArt = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${pokemonId}.png`;
  const genericShinyOfficialArt = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/shiny/${pokemonId}.png`;
  const genericSprite = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${pokemonId}.png`;
  const genericShinySprite = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/shiny/${pokemonId}.png`;

  const showdownName = getShowdownName(pokemonName);
  const showdownAnimated = `https://play.pokemonshowdown.com/sprites/ani/${showdownName}.gif`;
  const shinyShowdownAnimated = `https://play.pokemonshowdown.com/sprites/ani-shiny/${showdownName}.gif`;

  return {
    showdownUrl: showdownAnimated,
    shinyShowdownUrl: shinyShowdownAnimated,
    officialUrl: genericOfficialArt,
    shinyOfficialUrl: genericShinyOfficialArt,
    defaultUrl: genericSprite,
    shinyDefaultUrl: genericShinySprite,
  };
};

export const isPokemonListItemValid = (data: any): data is PokemonListItem => {
  if (!data || typeof data !== 'object') return false;

  // Validate required primitives and safety
  if (!Number.isSafeInteger(data.id) || data.id <= 0 || data.id > MAX_POKEMON_ID) return false;
  if (!isSafeString(data.name) || !data.name.trim()) return false;

  if (!isSafeUrl(data.imageUrl)) return false;
  if (!isSafeUrl(data.shinyImageUrl)) return false;
  if (!isSafeString(data.flavorText)) return false;

  // Validate arrays
  if (!Array.isArray(data.types)) return false;
  for (const t of data.types) {
    if (!isSafeString(t)) return false;
  }

  // Validate stats
  if (!Array.isArray(data.stats)) return false;
  for (const s of data.stats) {
    if (!s || typeof s !== 'object') return false;
    if (!isSafeString(s.name)) return false;
    if (!Number.isFinite(s.value)) return false;
  }

  // Validate abilities
  if (!Array.isArray(data.abilities)) return false;
  for (const a of data.abilities) {
    if (!isSafeString(a)) return false;
  }

  if (data.bst !== undefined && !Number.isFinite(data.bst)) return false;

  if (data.nameLower !== undefined && !isSafeString(data.nameLower)) return false;
  if (data.flavorTextLower !== undefined && !isSafeString(data.flavorTextLower)) return false;

  if (data.abilitiesLower !== undefined) {
    if (!Array.isArray(data.abilitiesLower)) return false;
    for (const a of data.abilitiesLower) {
      if (!isSafeString(a)) return false;
    }
  }

  return true;
};

// Validator for PokemonListItem to ensure cache integrity
export const validatePokemonListItem = (data: any): PokemonListItem | null => {
  if (!data || typeof data !== 'object') return null;

  const id = validateSafeNumber(data.id);
  const name = sanitizeString(data.name);

  // Essential fields must be present
  if (!id || !name) return null;

  return {
    id,
    name,
    imageUrl: sanitizeUrl(data.imageUrl),
    shinyImageUrl: sanitizeUrl(data.shinyImageUrl),
    types: Array.isArray(data.types) ? data.types.map((t: any) => sanitizeString(String(t))) : [],
    flavorText: sanitizeString(data.flavorText),
    stats: Array.isArray(data.stats)
      ? data.stats.map((s: any) => ({
          name: sanitizeString(s.name),
          value: validateSafeNumber(s.value) || 0,
        }))
      : [],
    abilities: Array.isArray(data.abilities)
      ? data.abilities.map((a: any) => sanitizeString(String(a)))
      : [],
    bst: validateSafeNumber(data.bst),
    nameLower: sanitizeString(data.nameLower),
    flavorTextLower: sanitizeString(data.flavorTextLower),
    abilitiesLower: Array.isArray(data.abilitiesLower)
      ? data.abilitiesLower.map((a: any) => sanitizeString(String(a)))
      : [],
  };
};

const isFresh = (timestamp: unknown) => {
  const age = Date.now() - Number(timestamp);
  return age >= 0 && age < CACHE_TTL;
};

export const fetchAllPokemons = async (
  signal?: AbortSignal,
  onStale?: (list: PokemonListItem[]) => void,
  requireComplete = false
): Promise<PokemonListItem[]> => {
  let stale: PokemonListItem[] | undefined;
  try {
    // v2 had no guaranteed ability order. Keep it available offline, but never
    // let its timestamp postpone an upgrade or a reconnect refresh.
    const current = await get(CACHE_KEY);
    const cached = current ?? (await get(LEGACY_CATALOG_KEY));
    const cachedTimestamp = current ? await get(CACHE_TIMESTAMP_KEY) : undefined;
    if (Array.isArray(cached) && cached.length) {
      // Older entries may include quotes or control characters in flavor text.
      const list = cached.map((p) => {
        if (typeof p?.flavorText !== 'string' || isSafeString(p.flavorText)) return p;
        const flavorText = sanitizeString(p.flavorText);
        return { ...p, flavorText, flavorTextLower: flavorText.toLowerCase() };
      });
      if (
        list.every(isPokemonListItemValid) &&
        new Set(list.map((p) => p.id)).size === list.length &&
        (!requireComplete || isCompleteCatalog(list))
      ) {
        if (isFresh(cachedTimestamp)) return list;
        stale = list;
      }
    }
  } catch (e) {
    console.warn('Failed to load pokemon list from cache', e);
  }

  signal?.throwIfAborted();
  if (stale) onStale?.(stale);
  try {
    return await refreshCatalog(signal, stale, requireComplete);
  } catch (error) {
    // React Query retains published data on refresh failure and retries on reconnect.
    if (stale && !onStale && !signal?.aborted) return stale;
    throw error;
  }
};

const refreshCatalog = async (
  signal?: AbortSignal,
  stale?: PokemonListItem[],
  requireComplete = false
) => {
  const data = await retryApiCall(
    () =>
      queryPokeAPI<FetchAllPokemonQuery>(
        fetchAllPokemonQuery,
        { limit: MAX_POKEMON_ID },
        { signal }
      ),
    stale ? 1 : 3,
    2000, // start with 2s delay
    signal
  );

  const processed = processCatalog(data.pokemon, stale);
  if (requireComplete && !isCompleteCatalog(processed)) {
    throw new Error('Incomplete live catalog');
  }
  signal?.throwIfAborted();
  scheduleIdleTask(async () => {
    try {
      await set(CACHE_KEY, processed);
      await set(CACHE_TIMESTAMP_KEY, Date.now());
    } catch (e) {
      console.warn('Failed to cache pokemon list', e);
    }
  });
  return processed;
};

// A partial refresh must not displace the complete snapshot or enter the live cache.
function isCompleteCatalog(list: PokemonListItem[]) {
  const stats = new Set(['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed']);
  return (
    list.length === MAX_POKEMON_ID &&
    new Set(list.map(({ name }) => name)).size === MAX_POKEMON_ID &&
    list.every(
      (entry, index) =>
        entry.id === index + 1 &&
        entry.stats.length === stats.size &&
        new Set(entry.stats.map(({ name }) => name)).size === stats.size &&
        entry.stats.every(
          ({ name, value }) =>
            stats.has(name) && Number.isInteger(value) && value > 0 && value <= MAX_STAT_VALUE
        ) &&
        entry.abilities.length > 0 &&
        entry.abilities.every((ability) => ability !== 'unknown' && /^[a-z0-9-]+$/.test(ability)) &&
        entry.types.length > 0 &&
        entry.types.length <= 2 &&
        entry.types.every((type) => Object.hasOwn(TYPE_RELATIONS, type))
    )
  );
}

/** The optional snapshot must never refresh the live catalog's IndexedDB timestamp. */
export async function fetchCatalogSnapshot(signal: AbortSignal) {
  const timeout = AbortSignal.timeout(15000);
  const response = await fetch(`/catalog/${CATALOG_SNAPSHOT_DATE}.ndjson`, {
    signal: AbortSignal.any?.([signal, timeout]) ?? timeout,
    // Same-site deployments may require a preview session. Never follow an asset redirect.
    credentials: 'same-origin',
    mode: 'same-origin',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw new Error('Catalog snapshot unavailable');
  const lines = (await response.text()).trim().split('\n');
  signal.throwIfAborted();
  if (lines.length !== MAX_POKEMON_ID) throw new Error('Incomplete catalog snapshot');
  const rows: FetchAllPokemonQuery['pokemon'] = lines.map((line) => JSON.parse(line));
  const catalog = processCatalog(rows);
  if (!isCompleteCatalog(catalog)) throw new Error('Invalid catalog snapshot');
  return catalog;
}

function processCatalog(rows: FetchAllPokemonQuery['pokemon'], stale?: PokemonListItem[]) {
  const ids = new Set<number>();
  const processed = rows.map((p) => {
    if (
      !p ||
      !isSafeString(p.name) ||
      !Array.isArray(p.pokemontypes) ||
      !Array.isArray(p.pokemonstats) ||
      !Array.isArray(p.pokemonabilities) ||
      ids.has(p.id)
    ) {
      throw new Error('Invalid or duplicate Pokémon catalog row');
    }
    ids.add(p.id);
    // Compact sprites are used in List View and on limited connections.
    const genericSprite = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${p.id}.png`;
    const genericShinySprite = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/shiny/${p.id}.png`;
    const flavorText = sanitizeString(
      p.pokemonspecy?.pokemonspeciesflavortexts?.[0]?.flavor_text?.replace(
        FLAVOR_TEXT_SANITIZATION_REGEX,
        ' '
      )
    );
    const stats = p.pokemonstats.map((s) => ({
      name: s.stat?.name || 'unknown',
      value: s.base_stat,
    }));
    const types = p.pokemontypes.map((t) => t.type?.name || 'unknown');
    const bst = stats.reduce((sum, stat) => sum + stat.value, 0);

    return {
      id: p.id,
      name: p.name,
      imageUrl: genericSprite,
      shinyImageUrl: genericShinySprite,
      types,
      flavorText: flavorText,
      stats: stats,
      bst: bst,
      abilities: p.pokemonabilities.map((a) => a.ability?.name || 'unknown'),
      // Optimization: Pre-compute lowercased values for filtering
      nameLower: p.name.toLowerCase(),
      flavorTextLower: flavorText.toLowerCase(),
      abilitiesLower: p.pokemonabilities.map((a) => a.ability?.name.toLowerCase() || 'unknown'),
    };
  });

  // This query covers the entire national catalog. Never replace it with a subset,
  // even if every returned row is valid or new IDs conceal missing ones.
  if (
    !processed.length ||
    !processed.every(isPokemonListItemValid) ||
    stale?.some(({ id }) => !ids.has(id))
  ) {
    throw new Error('Invalid or incomplete Pokémon catalog');
  }
  return processed;
}

export interface Move {
  id: number;
  name: string;
  type: string;
  category: string;
  power: number | null;
  accuracy: number | null;
  pp: number;
}

// Item type is now defined in src/types.ts and imported above.
// Re-export for backwards compatibility with existing consumers.
export type { Item } from '../types';

export const isMoveValid = (data: any): data is Move => {
  if (!data || typeof data !== 'object') return false;

  if (typeof data.id !== 'number' || data.id === 0) return false;
  if (!isSafeString(data.name)) return false;

  if (data.type && !isSafeString(data.type)) return false;
  if (data.category && !isSafeString(data.category)) return false;

  if (data.power !== null && (typeof data.power !== 'number' || !isSafeNumber(data.power, 0, 1000)))
    return false;
  if (
    data.accuracy !== null &&
    (typeof data.accuracy !== 'number' || !isSafeNumber(data.accuracy, 0, 100))
  )
    return false;

  if (typeof data.pp !== 'number' || !isSafeNumber(data.pp, 0, 100)) return false;

  return true;
};

export const isItemValid = (data: any): data is Item => {
  if (!data || typeof data !== 'object') return false;

  if (typeof data.id !== 'number' || data.id === 0) return false;
  if (!isSafeString(data.name)) return false;

  if (typeof data.cost !== 'number') return false;
  if (!isSafeString(data.flavorText)) return false;
  if (!isSafeUrl(data.imageUrl)) return false;

  return true;
};
const validateMove = (data: any): Move | null => {
  if (!data || typeof data !== 'object') return null;
  const id = validateSafeNumber(data.id);
  const name = sanitizeString(data.name);
  if (!id || !name) return null;

  return {
    id,
    name,
    type: sanitizeString(data.type) || 'normal',
    category: sanitizeString(data.category) || 'status',
    power: validateSafeNumber(data.power, 0, 1000) ?? null,
    accuracy: validateSafeNumber(data.accuracy, 0, 100) ?? null,
    pp: validateSafeNumber(data.pp, 0, 100) || 0,
  };
};

const validateItem = (data: any): Item | null => {
  if (!data || typeof data !== 'object') return null;
  const id = validateSafeNumber(data.id);
  const name = sanitizeString(data.name);
  if (!id || !name) return null;

  return {
    id,
    name,
    cost: validateSafeNumber(data.cost) || 0,
    flavorText: sanitizeString(data.flavorText),
    imageUrl: sanitizeUrl(data.imageUrl),
    nameLower: data.nameLower || name.toLowerCase(),
  };
};

export const fetchAllMoves = async (): Promise<Move[]> => {
  // Basic caching
  try {
    const cached = await get(MOVES_CACHE_KEY);
    const cachedTimestamp = await get(MOVES_CACHE_TIMESTAMP_KEY);

    let isCacheValid = false;
    if (cachedTimestamp) {
      const timestamp =
        typeof cachedTimestamp === 'number' ? cachedTimestamp : parseInt(cachedTimestamp, 10);
      if (!isNaN(timestamp) && Date.now() - timestamp < CACHE_TTL) {
        isCacheValid = true;
      } else {
        logger.debug('Moves cache expired, refetching...');
      }
    }

    if (cached && isCacheValid) {
      const parsed = cached;
      if (Array.isArray(parsed)) {
        let validated: Move[] = parsed;
        let isValid = true;
        for (const item of parsed) {
          if (!isMoveValid(item)) {
            isValid = false;
            break;
          }
        }

        if (!isValid) {
          validated = parsed.map(validateMove).filter((m): m is Move => m !== null);
        }
        if (validated.length > 0) return validated;
        // If validation resulted in empty array (all invalid), treat as corrupted
        console.warn('Cached moves failed validation, refetching...');
        await del(MOVES_CACHE_KEY);
      }
    }
  } catch (e) {
    console.warn('Corrupted moves cache, refetching...', e);
    await del(MOVES_CACHE_KEY);
  }

  try {
    const data = await queryPokeAPI<FetchMovesQuery>(fetchMovesQuery);
    const moves = data.move
      .map((m) => ({
        id: m.id,
        name: m.name,
        type: m.type?.name || 'normal',
        category: m.movedamageclass?.name || 'status',
        power: m.power,
        accuracy: m.accuracy,
        pp: m.pp,
      }))
      .map(validateMove)
      .filter((m: Move | null): m is Move => m !== null);

    scheduleIdleTask(async () => {
      try {
        await set(MOVES_CACHE_KEY, moves);
        await set(MOVES_CACHE_TIMESTAMP_KEY, Date.now());
      } catch (e) {
        console.error('Failed to cache moves', e);
      }
    });
    return moves;
  } catch (e) {
    console.error('Failed to fetch moves', e);
    return [];
  }
};

export const fetchAllItems = async (): Promise<Item[]> => {
  try {
    const cached = await get(ITEMS_CACHE_KEY);
    const cachedTimestamp = await get(ITEMS_CACHE_TIMESTAMP_KEY);

    let isCacheValid = false;
    if (cachedTimestamp) {
      const timestamp =
        typeof cachedTimestamp === 'number' ? cachedTimestamp : parseInt(cachedTimestamp, 10);
      if (!isNaN(timestamp) && Date.now() - timestamp < CACHE_TTL) {
        isCacheValid = true;
      } else {
        logger.debug('Items cache expired, refetching...');
      }
    }

    if (cached && isCacheValid) {
      const parsed = cached;
      if (Array.isArray(parsed)) {
        let validated: Item[] = parsed;
        let isValid = true;
        for (const item of parsed) {
          if (!isItemValid(item)) {
            isValid = false;
            break;
          }
        }

        if (!isValid) {
          validated = parsed.map(validateItem).filter((i): i is Item => i !== null);
        }
        if (validated.length > 0) return validated;
        console.warn('Cached items failed validation, refetching...');
        await del(ITEMS_CACHE_KEY);
      }
    }
  } catch (e) {
    console.warn('Corrupted items cache, refetching...', e);
    await del(ITEMS_CACHE_KEY);
  }

  try {
    const data = await queryPokeAPI<FetchItemsQuery>(fetchItemsQuery);
    const items: Item[] = [];
    for (const i of data.item) {
      const itemData = {
        id: i.id,
        name: i.name,
        cost: i.itemprices?.[0]?.purchase_price ?? 0,
        flavorText: i.itemflavortexts?.[0]?.flavor_text || '',
        imageUrl: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${i.name}.png`,
      };
      const validated = validateItem(itemData);
      if (validated) {
        items.push(validated);
      }
    }

    scheduleIdleTask(async () => {
      try {
        await set(ITEMS_CACHE_KEY, items);
        await set(ITEMS_CACHE_TIMESTAMP_KEY, Date.now());
      } catch (e) {
        console.error('Failed to cache items', e);
      }
    });
    return items;
  } catch (e) {
    console.error('Failed to fetch items', e);
    return [];
  }
};

export interface MoveDexItem extends PokemonMove {
  nameLower: string;
  typeLower: string;
}

export interface AbilityDexItem {
  name: string;
  effect: string;
}

export interface ItemDexItem {
  name: string;
  category: string;
  effect: string;
  sprite: string;
}

/** Throws on failure so React Query can retry. */
export const fetchMoveDex = async (signal?: AbortSignal): Promise<MoveDexItem[]> => {
  const data = await queryPokeAPI<FetchMoveDexQuery>(fetchMoveDexQuery, {}, { signal });
  return data.move.map((m) => {
    const name = m.name;
    const type = m.type?.name || 'normal';
    return {
      name,
      type,
      damageClass: m.movedamageclass?.name || 'status',
      power: m.power ?? null,
      accuracy: m.accuracy ?? null,
      pp: m.pp ?? 0,
      learnMethod: '',
      level: 0,
      nameLower: name.toLowerCase().replace(/-/g, ' '),
      typeLower: type.toLowerCase().replace(/-/g, ' '),
    };
  });
};

/** Throws on failure so React Query can retry. */
export const fetchAbilityDex = async (signal?: AbortSignal): Promise<AbilityDexItem[]> => {
  const data = await queryPokeAPI<FetchAbilityDexQuery>(fetchAbilityDexQuery, {}, { signal });
  return data.ability.map((a) => ({
    name: a.name,
    effect: a.abilityeffecttexts[0]?.effect || 'No description available.',
  }));
};

/** Throws on failure so React Query can retry. */
export const fetchItemDex = async (signal?: AbortSignal): Promise<ItemDexItem[]> => {
  const items: FetchItemDexQuery['item'] = [];
  const limit = 500;
  let after = 0;
  while (true) {
    signal?.throwIfAborted();
    const { item } = await queryPokeAPI<FetchItemDexQuery>(
      fetchItemDexQuery,
      { after, limit },
      { signal }
    );
    for (const row of item) {
      if (!Number.isSafeInteger(row.id) || row.id <= after)
        throw new Error('Invalid Item Dex page');
      after = row.id;
      items.push(row);
    }
    if (item.length < limit) break;
  }
  return items.map((item) => ({
    name: item.name,
    category: item.itemcategory?.name || 'Misc',
    effect: item.itemeffecttexts[0]?.effect || 'No description available.',
    sprite: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${encodeURIComponent(item.name)}.png`,
  }));
};

const ENCOUNTER_CACHE_PREFIX = 'pokemon_encounters_';
/** Tracks LRU order of pokemon IDs with encounter cache entries (most recent last). */
const ENCOUNTER_LRU_KEY = 'pokemon_encounters_lru';
/** Cap IndexedDB encounter cache size (mirrors soundService audio cache). */
const ENCOUNTER_CACHE_MAX_ENTRIES = 50;
// v1 omitted valid zero entries such as Victini in the Unova Dex.
const REGIONAL_DEX_CACHE_PREFIX = 'pokedex_regional_v2_';

const encounterCacheKey = (pokemonId: number) => `${ENCOUNTER_CACHE_PREFIX}${pokemonId}`;
const encounterTsKey = (pokemonId: number) => `${ENCOUNTER_CACHE_PREFIX}${pokemonId}_ts`;

/** Exported for tests. */
export const getEncounterCacheMaxEntries = () => ENCOUNTER_CACHE_MAX_ENTRIES;

/**
 * Marks `pokemonId` as most-recently-used and evicts least-recent entries when over max.
 * Deletes both data and timestamp keys for evicted IDs.
 */
const touchEncounterCacheLru = async (pokemonId: number): Promise<void> => {
  let order: number[] = [];
  try {
    const stored = await get(ENCOUNTER_LRU_KEY);
    if (Array.isArray(stored)) {
      order = stored.filter((id): id is number => typeof id === 'number');
    }
  } catch {
    order = [];
  }

  order = order.filter((id) => id !== pokemonId);
  order.push(pokemonId);

  while (order.length > ENCOUNTER_CACHE_MAX_ENTRIES) {
    const evictId = order.shift();
    if (evictId === undefined) break;
    try {
      await del(encounterCacheKey(evictId));
      await del(encounterTsKey(evictId));
    } catch {
      // Best-effort eviction
    }
  }

  await set(ENCOUNTER_LRU_KEY, order);
};

// --- Encounter Locations ---

export const fetchEncounterLocations = async (pokemonId: number): Promise<PokemonEncounter[]> => {
  const cacheKey = encounterCacheKey(pokemonId);
  const tsKey = encounterTsKey(pokemonId);

  try {
    const cached = await get(cacheKey);
    const ts = await get(tsKey);
    if (
      Array.isArray(cached) &&
      isFresh(ts) &&
      cached.every(
        (e) =>
          typeof e?.locationName === 'string' &&
          typeof e.gameVersion === 'string' &&
          typeof e.encounterMethod === 'string' &&
          Number.isFinite(e.minLevel) &&
          Number.isFinite(e.maxLevel) &&
          Number.isFinite(e.chance)
      )
    ) {
      scheduleIdleTask(() => {
        void touchEncounterCacheLru(pokemonId).catch(() => {
          // Best-effort LRU touch
        });
      });
      return cached as PokemonEncounter[];
    }
  } catch {
    // Storage can be disabled independently of network access.
  }

  const data = await queryPokeAPI<GetEncounterLocationsQuery>(getEncounterLocationsQuery, {
    pokemonId,
  });

  const encounters: PokemonEncounter[] = data.encounter.map((enc) => ({
    locationName: enc.locationarea?.location?.name?.replace(/-/g, ' ') ?? 'Unknown',
    gameVersion: enc.version?.name?.replace(/-/g, ' ') ?? 'Unknown',
    encounterMethod: enc.encounterslot?.encountermethod?.name?.replace(/-/g, ' ') ?? 'Unknown',
    minLevel: enc.min_level,
    maxLevel: enc.max_level,
    chance: enc.encounterslot?.rarity ?? 0,
  }));

  scheduleIdleTask(async () => {
    try {
      await set(cacheKey, encounters);
      await set(tsKey, Date.now());
      await touchEncounterCacheLru(pokemonId);
    } catch (e) {
      console.error('Failed to cache encounter locations', e);
    }
  });

  return encounters;
};

// --- Regional Dex Map ---

const regionalRequests = new Map<string, Promise<Map<number, number>>>();

export const fetchRegionalDexMap = async (pokedexName: string): Promise<Map<number, number>> => {
  if (!POKEDEX_OPTIONS.some((option) => option.value === pokedexName)) {
    throw new Error('Unknown regional dex');
  }
  const pending = regionalRequests.get(pokedexName);
  if (pending) return pending;
  const request = loadRegionalDex(pokedexName).finally(() => regionalRequests.delete(pokedexName));
  regionalRequests.set(pokedexName, request);
  return request;
};

const parseRegionalDex = (entries: unknown) => {
  if (!Array.isArray(entries) || !entries.length) throw new Error('Empty regional dex');
  const map = new Map<number, number>();
  for (const pair of entries) {
    // Victini is #000 in Unova.
    if (
      !Array.isArray(pair) ||
      pair.length !== 2 ||
      !Number.isInteger(pair[0]) ||
      !isSafeNumber(pair[0], 1, 100000) ||
      !Number.isInteger(pair[1]) ||
      !isSafeNumber(pair[1], 0, 100000) ||
      map.has(pair[0])
    ) {
      throw new Error('Invalid regional dex entry');
    }
    map.set(pair[0], pair[1]);
  }
  return map;
};

const loadRegionalDex = async (pokedexName: string) => {
  const cacheKey = `${REGIONAL_DEX_CACHE_PREFIX}${pokedexName}`;
  const tsKey = `${cacheKey}_ts`;

  try {
    const cached = await get(cacheKey);
    const ts = await get(tsKey);
    if (cached && isFresh(ts)) return parseRegionalDex(cached);
  } catch {
    // Ignore corrupt or inaccessible storage and replace it on success.
  }

  const data = await queryPokeAPI<GetRegionalDexQuery>(getRegionalDexQuery, { pokedexName });
  const entries = data.pokemondexnumber.map((e) => [e.pokemon_species_id, e.pokedex_number]);
  const map = parseRegionalDex(entries);

  scheduleIdleTask(async () => {
    try {
      await set(cacheKey, entries);
      await set(tsKey, Date.now());
    } catch (e) {
      console.error('Failed to cache regional dex', e);
    }
  });

  return map;
};

export const fetchPokemonDetails = async (id: number): Promise<PokemonDetails | null> => {
  const data = await queryPokeAPI<GetPokemonDetailsQuery>(getPokemonDetailsQuery, { id });

  const species = data.pokemonspecies[0];
  if (!species) return null;

  const defaultPokemon = species.pokemons.find((p) => p.is_default) || species.pokemons[0];
  if (!defaultPokemon) return null;

  const flavorText =
    species.pokemonspeciesflavortexts[0]?.flavor_text?.replace(
      FLAVOR_TEXT_SANITIZATION_REGEX,
      ' '
    ) || 'No description available.';

  const forms = species.pokemons.map((p): PokemonForm => {
    const { officialUrl, shinyOfficialUrl } = extractSpriteUrls(p.id, p.name);

    let formName = p.name.replace(species.name, '').trim();
    if (formName.startsWith('-')) formName = formName.substring(1);
    if (formName === '') formName = 'Default';

    return {
      id: p.id,
      name: p.name,
      formName: formName.replace(/-/g, ' '),
      isDefault: p.is_default,
      types: p.pokemontypes.map((t) => t.type?.name || 'unknown'),
      imageUrl: officialUrl,
      shinyImageUrl: shinyOfficialUrl,
      height: p.height ?? 0,
      weight: p.weight ?? 0,
      stats: (p.pokemonstats || []).map((s) => ({
        name: s.stat?.name || 'unknown',
        value: s.base_stat,
      })),
      abilities: (p.pokemonabilities || []).map((a) => ({
        name: a.ability?.name || 'unknown',
      })),
    };
  });

  const defaultForm = forms.find((f) => f.isDefault) || forms[0];

  const {
    showdownUrl,
    shinyShowdownUrl,
    officialUrl,
    shinyOfficialUrl,
    defaultUrl,
    shinyDefaultUrl,
  } = extractSpriteUrls(defaultPokemon.id, defaultPokemon.name);

  const spritesBlob = defaultPokemon.pokemonsprites?.[0]?.sprites;
  const genSprites = spritesBlob ? parseGenSprites(spritesBlob) : {};

  return {
    id: defaultPokemon.id,
    name: species.name, // Use the base species name for consistency
    imageUrl: showdownUrl || defaultUrl,
    shinyImageUrl: shinyShowdownUrl || shinyDefaultUrl,
    detailImageUrl: officialUrl,
    shinyDetailImageUrl: shinyOfficialUrl,
    types: defaultForm.types,
    height: defaultForm.height,
    weight: defaultForm.weight,
    stats: defaultForm.stats,
    abilities: defaultForm.abilities,
    genSprites: genSprites,
    evolutionChain:
      species.evolutionchain?.pokemonspecies?.map((e) => {
        const [primary, ...alternatives] = evolutionMethods(e);
        return {
          id: e.id,
          name: e.name,
          imageUrl: extractSpriteUrls(e.id, e.name).defaultUrl,
          ...primary,
          alternatives,
          evolvesFromId: e.evolves_from_species_id,
        };
      }) || [],
    color: species.pokemoncolor?.name || 'gray',
    habitat: species.pokemonhabitat?.name || 'Unknown',
    captureRate: species.capture_rate ?? 0,
    baseHappiness: species.base_happiness ?? 0,
    genderRate: species.gender_rate ?? -1,
    genus: species.pokemonspeciesnames[0]?.genus || 'Unknown',
    flavorText: flavorText,
    weaknesses: [], // Will be calculated on the client
    eggGroups: species.pokemonegggroups?.map((g) => g.egggroup?.name || 'Unknown') || [],
    growthRate: species.growthrate?.name?.replace(/-/g, ' ') || 'Unknown',
    shape: species.pokemonshape?.name || 'Unknown',
    // Moves are loaded separately via fetchPokemonMoves to keep this query slim.
    moves: [],
    forms: forms,
  };
};

const mapPokemonMoves = (
  rows: GetPokemonMovesQuery['pokemon'][number]['pokemonmoves']
): PokemonMove[] =>
  (rows || []).map((m) => ({
    name: m.move?.name?.replace(/-/g, ' ') || 'Unknown Move',
    type: m.move?.type?.name || 'normal',
    power: m.move?.power ?? null,
    accuracy: m.move?.accuracy ?? null,
    pp: m.move?.pp ?? 0,
    priority: m.move?.priority || 0,
    damageClass: m.move?.movedamageclass?.name || 'status',
    learnMethod: m.movelearnmethod?.name?.replace(/-/g, ' ') || 'Unknown',
    level: m.level,
    versionGroup: m.versiongroup?.name?.replace(/-/g, ' ') || undefined,
    learnsetGeneration: m.versiongroup?.generation_id ?? undefined,
  }));

/** Lazy-loaded move list for a single pokemon form id (default form typically). */
export const fetchPokemonMoves = async (id: number): Promise<PokemonMove[]> => {
  const data = await queryPokeAPI<GetPokemonMovesQuery>(getPokemonMovesQuery, { id });
  const pokemon = data.pokemon[0];
  if (!pokemon) return [];
  return mapPokemonMoves(pokemon.pokemonmoves);
};
