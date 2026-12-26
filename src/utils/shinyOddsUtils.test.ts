import { describe, expect, it } from 'vitest';
import {
  GENERATIONS,
  GenerationKey,
  SHINY_METHODS,
  SPARKLING_POWER_LEVELS,
  calculateShinyOdds,
  isShinyCharmAvailable,
  resolveShinyMethod,
} from './shinyOddsUtils';

const ALL_GENERATIONS = Object.keys(GENERATIONS) as GenerationKey[];
const CHARM_GENERATIONS: GenerationKey[] = ['gen5', 'gen6', 'gen7', 'gen8', 'gen9'];
const UNSUPPORTED_GENERATIONS: GenerationKey[] = ['gen2', 'gen3', 'gen4'];

describe('isShinyCharmAvailable', () => {
  it('reports the Shiny Charm as available from Generation 5 onwards only', () => {
    for (const gen of ALL_GENERATIONS) {
      expect(isShinyCharmAvailable(gen)).toBe(CHARM_GENERATIONS.includes(gen));
    }
  });
});

describe('calculateShinyOdds with the Shiny Charm', () => {
  it.each([false, true])(
    'keeps the USUM maximum separate from normal rolls (Charm: %s)',
    (charm) => {
      expect(calculateShinyOdds('gen7', 'wormhole', charm)).toEqual({ odds: 0.36, text: '36%' });
      expect(calculateShinyOdds('gen7', 'random', charm).odds).toBeCloseTo(
        charm ? 0.000732243 : 1 / 4096,
        9
      );
    }
  );

  it.each([
    ['gen8', 'random', 1, 3],
    ['gen8', 'battle_count', 7, 9],
    ['gen7', 'sos', 13, 15],
    ['gen6', 'friend_safari', 5, 7],
    ['gen6', 'chain_fishing', 41, 43],
  ] as const)('uses the right rolls for %s %s', (gen, id, base, boosted) => {
    expect(calculateShinyOdds(gen, id, false).odds).toBeCloseTo(1 - (4095 / 4096) ** base, 12);
    expect(calculateShinyOdds(gen, id, true).odds).toBeCloseTo(1 - (4095 / 4096) ** boosted, 12);
  });
  it('ignores the Shiny Charm in generations where it does not exist', () => {
    for (const gen of UNSUPPORTED_GENERATIONS) {
      for (const method of SHINY_METHODS[gen]) {
        expect(calculateShinyOdds(gen, method.id, true)).toEqual(
          calculateShinyOdds(gen, method.id, false)
        );
      }
    }
  });

  it('keeps the existing no-Charm values for unsupported generations', () => {
    expect(calculateShinyOdds('gen3', 'random', true)).toEqual({
      odds: 1 / 8192,
      text: '1 in 8192',
    });
    expect(calculateShinyOdds('gen4', 'random', true)).toEqual({
      odds: 1 / 8192,
      text: '1 in 8192',
    });
    expect(calculateShinyOdds('gen4', 'masuda', true)).toEqual({
      odds: 5 / 8192,
      text: '1 in 1638',
    });
  });

  it('applies the existing Charm bonus from Generation 5 onwards', () => {
    expect(calculateShinyOdds('gen5', 'random', true)).toEqual({
      odds: 3 / 8192,
      text: '1 in 2731',
    });
    expect(calculateShinyOdds('gen5', 'masuda', true)).toEqual({
      odds: 8 / 8192,
      text: '1 in 1024',
    });
    expect(calculateShinyOdds('gen6', 'random', true)).toEqual({
      odds: 1 - (4095 / 4096) ** 3,
      text: '1 in 1366',
    });
    expect(calculateShinyOdds('gen6', 'masuda', true)).toEqual({
      odds: 1 - (4095 / 4096) ** 8,
      text: '1 in 512',
    });
    expect(calculateShinyOdds('gen8', 'dynamax_adventures', true)).toEqual({
      odds: 1 / 100,
      text: '1 in 100',
    });
    expect(calculateShinyOdds('gen9', 'random', true)).toEqual({
      odds: 1 - (4095 / 4096) ** 3,
      text: '1 in 1366',
    });
    expect(calculateShinyOdds('gen9', 'masuda', true)).toEqual({
      odds: 1 - (4095 / 4096) ** 8,
      text: '1 in 512',
    });
    expect(calculateShinyOdds('gen9', 'outbreak', true)).toEqual({
      odds: 1 - (4095 / 4096) ** 5,
      text: '1 in 820',
    });
  });
});

describe('Sparkling Power (Gen 9)', () => {
  it('is offered once, as a level modifier rather than a hunting method', () => {
    expect(SHINY_METHODS.gen9.some((method) => method.id === 'sandwich')).toBe(false);
    expect(SHINY_METHODS.gen9.some((method) => /sparkling power/i.test(method.name))).toBe(false);
  });

  it.each([
    ['random', false, [1, 2, 3, 4]],
    ['random', true, [3, 4, 5, 6]],
    ['outbreak', false, [3, 4, 5, 6]],
    ['outbreak', true, [5, 6, 7, 8]],
    ['masuda', false, [6, 6, 6, 6]],
    ['masuda', true, [8, 8, 8, 8]],
  ] as const)('uses independent rolls at every level for %s (Charm: %s)', (id, charm, rolls) => {
    const denominators = [4096, 2048, 1366, 1024, 820, 683, 586, 512];
    for (const level of SPARKLING_POWER_LEVELS) {
      const count = rolls[level];
      const odds = 1 - (4095 / 4096) ** count;
      expect(calculateShinyOdds('gen9', id, charm, level)).toEqual({
        odds,
        text: `1 in ${denominators[count - 1]}`,
      });
      if (!charm && level === 0) expect(resolveShinyMethod('gen9', id)?.odds).toBe(odds);
    }
  });

  it('does not affect generations without sandwiches', () => {
    for (const gen of ALL_GENERATIONS.filter((generation) => generation !== 'gen9')) {
      for (const method of SHINY_METHODS[gen]) {
        expect(calculateShinyOdds(gen, method.id, false, 3)).toEqual(
          calculateShinyOdds(gen, method.id, false, 0)
        );
      }
    }
  });

  it('exposes every selectable level including Off', () => {
    expect(SPARKLING_POWER_LEVELS).toEqual([0, 1, 2, 3]);
  });
});

describe('resolveShinyMethod', () => {
  it('falls back to the first method when a removed or unknown id is supplied', () => {
    expect(resolveShinyMethod('gen9', 'sandwich')).toEqual(SHINY_METHODS.gen9[0]);
    expect(resolveShinyMethod('gen9', 'not-a-method')).toEqual(SHINY_METHODS.gen9[0]);
    expect(calculateShinyOdds('gen9', 'sandwich', false)).toEqual(
      calculateShinyOdds('gen9', 'random', false)
    );
  });
});
