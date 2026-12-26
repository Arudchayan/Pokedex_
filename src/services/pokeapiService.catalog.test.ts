import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { clear, set } from 'idb-keyval';
import {
  fetchAllPokemons,
  fetchItemDex,
  fetchRegionalDexMap,
  fetchEncounterLocations,
} from './pokeapiService';
import { queryPokeAPI } from './pokeapiClient';

vi.mock('./pokeapiClient', () => ({ queryPokeAPI: vi.fn() }));
const query = vi.mocked(queryPokeAPI);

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
    const key = 'pokedex_regional_original-unova';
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
    await set('pokedex_master_list_v2', list);
    await set('pokedex_master_list_timestamp', Date.now() - 86400001);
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
      pokemon: [{ id: 25, name: 'pikachu', pokemontypes: [], pokemonstats: [] }],
    });
    await expect(fetchAllPokemons(undefined, publish)).resolves.toMatchObject([{ id: 25 }]);
    expect(publish).not.toHaveBeenCalled();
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
