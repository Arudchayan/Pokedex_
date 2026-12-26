import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { clear, get, set } from 'idb-keyval';
import {
  fetchAllPokemons,
  fetchItemDex,
  fetchRegionalDexMap,
  fetchEncounterLocations,
} from './pokeapiService';
import { queryPokeAPI } from './pokeapiClient';

vi.mock('./pokeapiClient', () => ({ queryPokeAPI: vi.fn() }));
const query = vi.mocked(queryPokeAPI);
const row = (id: number) => ({
  id,
  name: `pokemon-${id}`,
  pokemontypes: [],
  pokemonstats: [],
  pokemonabilities: [],
});

describe('catalog service recovery', () => {
  beforeEach(async () => {
    await clear();
    query.mockReset();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('coalesces regional lookups, rejects invalid entries, and retries with Unova #000', async () => {
    await expect(fetchRegionalDexMap('bogus')).rejects.toThrow();
    expect(query).not.toHaveBeenCalled();
    const key = 'pokedex_regional_v2_original-unova';
    await set(key, [[494, '0']]);
    await set(`${key}_ts`, Date.now());
    const load = () => fetchRegionalDexMap('original-unova');
    query.mockResolvedValueOnce({
      pokemondexnumber: [{ pokemon_species_id: 494, pokedex_number: 0.5 }],
    });
    const results = await Promise.allSettled([load(), load()]);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected']);
    expect(query).toHaveBeenCalledTimes(1);
    query.mockResolvedValueOnce({
      pokemondexnumber: [{ pokemon_species_id: 494, pokedex_number: 0 }],
    });
    expect((await load()).get(494)).toBe(0);
    await vi.runAllTimersAsync();
    expect((await load()).get(494)).toBe(0);
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('bypasses a fresh legacy Unova cache that dropped Victini and stores the corrected map', async () => {
    const key = 'pokedex_regional_original-unova';
    await set(key, [[495, 1]]);
    await set(`${key}_ts`, Date.now());
    query.mockResolvedValueOnce({
      pokemondexnumber: [
        { pokemon_species_id: 494, pokedex_number: 0 },
        { pokemon_species_id: 495, pokedex_number: 1 },
      ],
    });
    expect((await fetchRegionalDexMap('original-unova')).get(494)).toBe(0);
    await vi.runAllTimersAsync();
    expect((await fetchRegionalDexMap('original-unova')).get(494)).toBe(0);
    expect(query).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['malformed row', [row(1), row(2), { id: 3 }]],
    ['malformed stat', [row(1), { ...row(2), pokemonstats: [{ base_stat: 'bad' }] }]],
    ['valid subset', [row(1)]],
    ['same-size substitution', [row(1), row(3)]],
    ['duplicate', [row(1), row(2), row(2)]],
    ['fractional ID', [row(1), row(2), row(2.5)]],
  ])('keeps stale data and timestamp after a refresh with a %s', async (_, pokemon) => {
    query.mockResolvedValueOnce({ pokemon: [row(1), row(2)] });
    const original = await fetchAllPokemons();
    await vi.runAllTimersAsync();
    const timestamp = await get('pokedex_master_list_v3_timestamp');
    vi.advanceTimersByTime(86400001);
    query.mockResolvedValue({ pokemon });
    await expect(fetchAllPokemons()).resolves.toEqual(original);
    const publish = vi.fn();
    await expect(fetchAllPokemons(undefined, publish)).rejects.toThrow();
    expect(publish).toHaveBeenCalledWith(original);
    await vi.runAllTimersAsync();
    expect(await get('pokedex_master_list_v3')).toEqual(original);
    expect(await get('pokedex_master_list_v3_timestamp')).toBe(timestamp);
  });

  it('keeps v2 available offline but refreshes its unordered abilities even within the TTL', async () => {
    const legacy = [
      {
        id: 437,
        name: 'bronzong',
        imageUrl: '',
        shinyImageUrl: '',
        types: ['steel', 'psychic'],
        stats: [],
        abilities: ['heatproof', 'levitate', 'heavy-metal'],
        flavorText: '',
      },
    ];
    await set('pokedex_master_list_v2', legacy);
    await set('pokedex_master_list_timestamp', Date.now());
    const publish = vi.fn();
    query.mockRejectedValueOnce(new Error('offline'));
    await expect(fetchAllPokemons(undefined, publish)).rejects.toThrow('offline');
    expect(publish).toHaveBeenCalledWith(legacy);
    expect(await get('pokedex_master_list_v3')).toBeUndefined();
    const ordered = ['levitate', 'heatproof', 'heavy-metal'];
    query.mockResolvedValueOnce({
      pokemon: [
        {
          ...row(437),
          name: 'bronzong',
          pokemonabilities: ordered.map((name) => ({ ability: { name } })),
        },
      ],
    });
    const refreshed = await fetchAllPokemons();
    expect(refreshed[0].abilities).toEqual(ordered);
    await vi.runAllTimersAsync();
    // Even if an old client writes a fresh v2 entry, v3 keeps slot order.
    await set('pokedex_master_list_v2', legacy);
    expect(await fetchAllPokemons()).toEqual(refreshed);
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('retains an expired catalog on network failure but propagates cancellation', async () => {
    const list = [
      {
        id: 1,
        name: 'bulbasaur',
        imageUrl: '',
        shinyImageUrl: '',
        types: [],
        stats: [],
        abilities: [],
        flavorText: '',
      },
    ];
    await set('pokedex_master_list_v3', list);
    await set('pokedex_master_list_v3_timestamp', Date.now() - 86400001);
    query.mockRejectedValue(new Error('offline'));
    await expect(fetchAllPokemons()).resolves.toEqual(list);
    await expect(fetchAllPokemons(AbortSignal.abort())).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('keeps encounter failures distinct from successful empty results', async () => {
    query.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ encounter: [] });
    await expect(fetchEncounterLocations(25)).rejects.toThrow('offline');
    await expect(fetchEncounterLocations(25)).resolves.toEqual([]);
  });

  it('never publishes an invalid stale list while replacing it from the API', async () => {
    await set('pokedex_master_list_v2', [{ id: 1, name: 'missing fields' }]);
    const publish = vi.fn();
    query.mockResolvedValueOnce({
      pokemon: [row(25)],
    });
    await expect(fetchAllPokemons(undefined, publish)).resolves.toMatchObject([{ id: 25 }]);
    expect(publish).not.toHaveBeenCalled();
  });

  it('never caches a partial refresh over an active full backup', async () => {
    query.mockResolvedValueOnce({ pokemon: [row(1)] });
    await expect(fetchAllPokemons(undefined, vi.fn(), true)).rejects.toThrow(
      'Incomplete live catalog'
    );
    await vi.runAllTimersAsync();
    expect(await get('pokedex_master_list_v3')).toBeUndefined();
    expect(await get('pokedex_master_list_v3_timestamp')).toBeUndefined();
  });

  it('loads sparse item IDs beyond 1,000 in bounded, ordered pages', async () => {
    const rows = Array.from({ length: 1222 }, (_, i) => ({
      id: 2 * i + 1,
      name: `item-${i}`,
      itemeffecttexts: [],
    }));
    query.mockImplementation(async (_, variables) => {
      const { after, limit } = variables as { after: number; limit: number };
      expect(limit).toBeLessThanOrEqual(500);
      return { item: rows.filter((r) => r.id > after).slice(0, limit) };
    });
    expect((await fetchItemDex()).map((r) => r.name)).toEqual(rows.map((r) => r.name));
    expect(query).toHaveBeenCalledTimes(3);
  });
});
