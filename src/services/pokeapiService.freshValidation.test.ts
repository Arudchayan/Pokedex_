import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchAllPokemons, fetchAllMoves, fetchAllItems } from './pokeapiService';
import { catalog, species } from '../../tests/fixtures/catalog';

describe('pokeapiService fresh data validation', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('fetchAllPokemons: rejects a mixed response instead of accepting a partial catalog', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          pokemon: [
            {
              ...species(1, 'valid', 'overgrow', 'grass'),
              pokemonsprites: [{ id: 1 }],
            },
            { id: 'bad', name: 'invalid-id' },
            { id: 2, name: null }, // Invalid name
            { id: 3, name: 'missing-arrays' }, // Missing arrays
            ...catalog().slice(4),
          ],
        },
      }),
    } as any);

    await expect(fetchAllPokemons()).rejects.toThrow(/invalid/i);
  });

  it('fetchAllMoves: filters out invalid entries from API', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          move: [
            { id: 1, name: 'valid', power: 100 },
            { id: 'bad', name: 'invalid-id' },
            { id: 2, name: 'invalid-power', power: 'huge' }, // Invalid power -> sanitized to null, but entry kept as valid Move (power becomes null)
          ],
        },
      }),
    } as any);

    const moves = await fetchAllMoves();
    expect(moves).toHaveLength(2);
    expect(moves[0].id).toBe(1);
    expect(moves[1].id).toBe(2);
    expect(moves[1].power).toBeNull();
  });

  it('fetchAllItems: filters out invalid entries from API', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          item: [
            { id: 1, name: 'valid', itemprices: [{ purchase_price: 100 }], itemflavortexts: [] },
            { id: 'bad', name: 'invalid-id' }, // This will have undefined flavortexts
          ],
        },
      }),
    } as any);

    const items = await fetchAllItems();
    expect(items).toHaveLength(1);
    expect(items[0].id).toBe(1);
  });
});
