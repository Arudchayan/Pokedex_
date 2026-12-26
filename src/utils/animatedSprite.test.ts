import { describe, expect, it } from 'vitest';
import { animatedSprite } from './animatedSprite';

describe('species animation sources', () => {
  it.each([25, 672, 10100, 10034])('keeps the numeric species or form ID %i', (id) => {
    const base =
      'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/showdown/';
    expect(animatedSprite(id, false)).toBe(`${base}${id}.gif`);
    expect(animatedSprite(id, true)).toBe(`${base}shiny/${id}.gif`);
  });

  it.each([
    [990, 'irontreads'],
    [1006, 'ironvaliant'],
    [1025, 'pecharunt'],
  ] as const)('uses the named pair for missing National Dex entry %i', (id, name) => {
    const base = 'https://play.pokemonshowdown.com/sprites/ani';
    expect(animatedSprite(id, false)).toBe(`${base}/${name}.gif`);
    expect(animatedSprite(id, true)).toBe(`${base}-shiny/${name}.gif`);
  });
});
