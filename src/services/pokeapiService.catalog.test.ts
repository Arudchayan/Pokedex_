import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { clear, get, set } from 'idb-keyval';
import {
  fetchAllPokemons,
  fetchItemDex,
  fetchRegionalDexMap,
  fetchEncounterLocations,
} from './pokeapiService';
import { queryPokeAPI } from './pokeapiClient';
import { cachedCatalog, catalog, species } from '../../tests/fixtures/catalog';

vi.mock('./pokeapiClient', () => ({ queryPokeAPI: vi.fn() }));
const query = vi.mocked(queryPokeAPI);
const key = 'pokedex_master_list_v3';
const timestampKey = `${key}_timestamp`;
const rows = catalog();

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
    ['malformed row', [{ id: 1 }, ...rows.slice(1)]],
    ['malformed stat', [{ ...rows[0], pokemonstats: [{ base_stat: 'bad' }] }, ...rows.slice(1)]],
    ['valid subset', rows.slice(0, 1000)],
    ['same-size substitution', [...rows.slice(0, -1), { ...rows[1024], id: 1026 }]],
    ['duplicate', [rows[1], ...rows.slice(1)]],
    ['fractional ID', [{ ...rows[0], id: 1.5 }, ...rows.slice(1)]],
  ])('keeps stale data and timestamp after a refresh with a %s', async (_, pokemon) => {
    query.mockResolvedValueOnce({ pokemon: rows });
    const original = await fetchAllPokemons();
    await vi.runAllTimersAsync();
    const timestamp = await get('pokedex_master_list_v3_timestamp');
    expect(timestamp).toBe(Date.now());
    vi.advanceTimersByTime(86400001);
    query.mockResolvedValue({ pokemon });
    await expect(fetchAllPokemons()).resolves.toEqual(original);
    const publish = vi.fn();
    await expect(fetchAllPokemons(undefined, publish)).rejects.toThrow();
    expect(publish).toHaveBeenCalledWith(original);
    await vi.runAllTimersAsync();
    expect(await get('pokedex_master_list_v3')).toEqual(original);
    expect(await get('pokedex_master_list_v3_timestamp')).toBe(timestamp);
    expect(query).toHaveBeenCalledTimes(3);
  });

  it('keeps v2 available offline but refreshes its unordered abilities even within the TTL', async () => {
    const legacy = cachedCatalog();
    legacy[436] = {
      ...legacy[436],
      name: 'bronzong',
      types: ['steel', 'psychic'],
      abilities: ['heatproof', 'levitate', 'heavy-metal'],
    };
    await set('pokedex_master_list_v2', legacy);
    await set('pokedex_master_list_timestamp', Date.now());
    const publish = vi.fn();
    query.mockRejectedValueOnce(new Error('offline'));
    await expect(fetchAllPokemons(undefined, publish)).rejects.toThrow('offline');
    expect(publish).toHaveBeenCalledWith(legacy);
    expect(await get('pokedex_master_list_v3')).toBeUndefined();
    const ordered = ['levitate', 'heatproof', 'heavy-metal'];
    query.mockResolvedValueOnce({
      pokemon: catalog([
        {
          ...species(437, 'bronzong', 'levitate', 'steel', 'psychic'),
          pokemonabilities: ordered.map((name) => ({ ability: { name } })),
        },
      ]),
    });
    const refreshed = await fetchAllPokemons();
    expect(refreshed[436].abilities).toEqual(ordered);
    await vi.runAllTimersAsync();
    // Even if an old client writes a fresh v2 entry, v3 keeps slot order.
    await set('pokedex_master_list_v2', legacy);
    expect(await fetchAllPokemons()).toEqual(refreshed);
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('retains an expired catalog on network failure but propagates cancellation', async () => {
    const list = cachedCatalog();
    list[0].name = 'bulbasaur';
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
      pokemon: catalog([species(25, 'pikachu', 'static', 'electric')]),
    });
    const result = await fetchAllPokemons(undefined, publish);
    expect(result).toHaveLength(1025);
    expect(result[24]).toMatchObject({ id: 25, name: 'pikachu' });
    expect(publish).not.toHaveBeenCalled();
  });

  it.each([
    ['1,000 valid rows', rows.slice(0, 1000)],
    ['one row', rows.slice(0, 1)],
    ['out of order IDs', [rows[1], rows[0], ...rows.slice(2)]],
    ['duplicate names', [{ ...rows[0], name: rows[1].name }, ...rows.slice(1)]],
    ['missing ability', [{ ...rows[0], pokemonabilities: [] }, ...rows.slice(1)]],
    ['unknown type', [species(1, 'first', 'pressure', 'unknown'), ...rows.slice(1)]],
    ['missing stats', [{ ...rows[0], pokemonstats: [] }, ...rows.slice(1)]],
  ])('rejects a cold live response with %s before publication or storage', async (_, pokemon) => {
    query.mockResolvedValueOnce({ pokemon });
    const publish = vi.fn();
    await expect(fetchAllPokemons(undefined, publish)).rejects.toThrow(/invalid or incomplete/i);
    expect(query).toHaveBeenCalledOnce();
    expect(publish).not.toHaveBeenCalled();
    await vi.runAllTimersAsync();
    expect(await get('pokedex_master_list_v3')).toBeUndefined();
    expect(await get('pokedex_master_list_v3_timestamp')).toBeUndefined();
  });

  it.each(['partial', 'invalid stats', 'wrong order', 'sparse'])(
    'replaces a fresh but %s v3 without publishing it',
    async (fault) => {
      const cached = cachedCatalog();
      if (fault === 'partial') cached.length = 1000;
      if (fault === 'invalid stats') cached[1024].stats[0].value = -1;
      if (fault === 'wrong order') [cached[0], cached[1]] = [cached[1], cached[0]];
      if (fault === 'sparse') delete cached[1000];
      await set(key, cached);
      await set(timestampKey, Date.now() - 1000);
      query.mockResolvedValueOnce({ pokemon: rows });
      const publish = vi.fn();
      const result = await fetchAllPokemons(undefined, publish);
      expect(publish).not.toHaveBeenCalled();
      expect(query).toHaveBeenCalledOnce();
      expect(result.map((p) => p.id)).toEqual(rows.map((p) => p.id));
      await vi.runAllTimersAsync();
      expect(await get(key)).toEqual(result);
      expect(await get(timestampKey)).toBe(Date.now());
    }
  );

  it('uses complete v2 as stale when a partial fresh v3 hides it', async () => {
    const legacy = cachedCatalog();
    const partial = legacy.slice(0, 1000);
    await set('pokedex_master_list_v2', legacy);
    await set(key, partial);
    const timestamp = Date.now() - 1000;
    await set(timestampKey, timestamp);
    query.mockRejectedValue(new Error('offline'));
    const publish = vi.fn();
    await expect(fetchAllPokemons(undefined, publish)).rejects.toThrow('offline');
    expect(publish).toHaveBeenCalledExactlyOnceWith(legacy);
    expect(query).toHaveBeenCalledOnce();
    await vi.runAllTimersAsync();
    expect(await get(key)).toEqual(partial);
    expect(await get(timestampKey)).toBe(timestamp);
  });

  it('never falls back to partial caches when all three network attempts fail', async () => {
    const partial = cachedCatalog().slice(0, 1000);
    const timestamp = Date.now();
    await set(key, partial);
    await set(timestampKey, timestamp);
    await set('pokedex_master_list_v2', partial);
    query.mockRejectedValue(new Error('offline'));
    const publish = vi.fn();
    const failure = expect(fetchAllPokemons(undefined, publish)).rejects.toThrow('offline');
    await vi.runAllTimersAsync();
    await failure;
    expect(query).toHaveBeenCalledTimes(3);
    expect(publish).not.toHaveBeenCalled();
    expect(await get(timestampKey)).toBe(timestamp);
    expect(await get(key)).toEqual(partial);
  });

  it('a late partial response cannot overwrite a concurrent complete refresh', async () => {
    let resolve!: (data: { pokemon: typeof rows }) => void;
    const pending = new Promise<{ pokemon: typeof rows }>((done) => {
      resolve = done;
    });
    query.mockReturnValueOnce(pending).mockResolvedValueOnce({ pokemon: rows });
    const late = fetchAllPokemons();
    const complete = await fetchAllPokemons();
    await vi.runAllTimersAsync();
    const timestamp = Date.now();
    expect(await get(timestampKey)).toBe(timestamp);
    vi.advanceTimersByTime(1000);
    resolve({ pokemon: rows.slice(0, 1000) });
    await expect(late).rejects.toThrow(/incomplete/i);
    await vi.runAllTimersAsync();
    expect(await get(key)).toEqual(complete);
    expect(await get(timestampKey)).toBe(timestamp);
    expect(query).toHaveBeenCalledTimes(2);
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
