import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchPokemonMoves } from '../services/pokeapiService';
import { computeOffensiveCoverage } from './teamCoverage';

describe('offensive coverage from PokéAPI learnsets', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    ['freeze-dry', 'ice', 'special', 70, 'dragon flying grass ground water'],
    ['ice-beam', 'ice', 'special', 90, 'dragon flying grass ground'],
    ['flying-press', 'fighting', 'physical', 100, 'dark fighting grass ice normal'],
    ['grass-knot', 'grass', 'special', null, 'ground rock water'],
    ['low-kick', 'fighting', 'physical', null, 'dark ice normal rock steel'],
    ['heavy-slam', 'steel', 'physical', null, 'fairy ice rock'],
    ['hard-press', 'steel', 'physical', 0, 'fairy ice rock'],
    ['electro-ball', 'electric', 'special', null, 'flying water'],
    ['heat-crash', 'fire', 'physical', null, 'bug grass ice steel'],
    ['seismic-toss', 'fighting', 'physical', null, ''],
    ['night-shade', 'ghost', 'special', null, ''],
    ['counter', 'fighting', 'physical', null, ''],
    ['sheer-cold', 'ice', 'special', null, ''],
    ['ruination', 'dark', 'special', 1, ''],
    ['comeuppance', 'dark', 'physical', 1, ''],
    ['thunder-wave', 'electric', 'status', null, ''],
    ['unknown', 'fire', 'physical', null, ''],
  ] as const)(
    'counts exactly the single-type weaknesses for %s',
    async (name, type, category, power, expected) => {
      const row = {
        level: 1,
        versiongroup: { name: 'scarlet-violet', generation_id: 9 },
        movelearnmethod: { name: 'level-up' },
        move: {
          name,
          type: { name: type },
          movedamageclass: { name: category },
          power,
          accuracy: 100,
          pp: 10,
          priority: 0,
        },
      };
      const data = { pokemon: [{ id: 1, pokemonmoves: [row] }] };
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ data })));
      const moves = await fetchPokemonMoves(1);
      const summary = computeOffensiveCoverage([], [moves]);
      expect(summary.coverageTypes.sort().join(' ')).toBe(expected);
      expect(summary.redundant).toEqual([]);
    }
  );
});
