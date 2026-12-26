import { describe, it, expect } from 'vitest';
import { applySort, filterPokemonList } from '../domain/pokemonList';
import { PokemonListItem } from '../types';

const samplePokemon: PokemonListItem[] = [
  {
    id: 1,
    name: 'bulbasaur',
    imageUrl: '',
    shinyImageUrl: '',
    types: ['grass', 'poison'],
    flavorText: 'A strange seed was planted on its back at birth.',
    stats: [
      { name: 'hp', value: 45 },
      { name: 'attack', value: 49 },
    ],
    abilities: ['overgrow', 'chlorophyll'],
  },
  {
    id: 4,
    name: 'charmander',
    imageUrl: '',
    shinyImageUrl: '',
    types: ['fire'],
    flavorText: 'Obviously prefers hot places.',
    stats: [
      { name: 'hp', value: 39 },
      { name: 'attack', value: 52 },
    ],
    abilities: ['blaze', 'solar-power'],
  },
  {
    id: 152,
    name: 'chikorita',
    imageUrl: '',
    shinyImageUrl: '',
    types: ['grass'],
    flavorText: 'A sweet aroma gently wafts from the leaf on its head.',
    stats: [
      { name: 'hp', value: 45 },
      { name: 'attack', value: 49 },
    ],
    abilities: ['overgrow', 'leaf-guard'],
  },
];

describe('filterPokemonList', () => {
  it('combines single-type and base stat limits with normalized abilities', () => {
    const list = samplePokemon.map((pokemon) => ({
      ...pokemon,
      abilitiesLower: pokemon.abilities,
    }));
    const options = {
      selectedGeneration: 'all',
      searchTerm: '',
      selectedTypes: [],
      selectedAbility: ' OVER ',
      minStats: {},
      flavorTextSearch: '',
      isMonoType: true,
    };
    expect(filterPokemonList(list, options)).toEqual([list[2]]);
    expect(filterPokemonList(list, { ...options, minBST: 95 })).toEqual([]);
    expect(filterPokemonList(list, { ...options, minBST: 94 })).toEqual([list[2]]);
  });

  it('keeps generation/type filters stable', () => {
    const filtered = filterPokemonList(samplePokemon, {
      searchTerm: '',
      selectedGeneration: 'Generation I',
      selectedTypes: ['grass'],
      flavorTextSearch: '',
      minStats: {},
      selectedAbility: '',
    });

    expect(filtered.map((pokemon) => pokemon.id)).toMatchSnapshot();
  });

  it('keeps combined search/stat/ability filters stable', () => {
    const filtered = filterPokemonList(samplePokemon, {
      searchTerm: 'saur',
      selectedGeneration: 'Generation I',
      selectedTypes: ['grass'],
      flavorTextSearch: 'seed',
      minStats: { attack: 40 },
      selectedAbility: 'over',
    });

    expect(filtered.map((pokemon) => pokemon.name)).toMatchSnapshot();
  });
});

describe('applySort', () => {
  it.each([
    ['id', [1, 4, 152]],
    ['name', [1, 4, 152]],
    ['type', [4, 1, 152]],
    ['favorite', [152, 4, 1]],
    ['bst', [4, 1, 152]],
    ['hp', [4, 1, 152]],
    ['regional-dex', [1, 4, 152]],
  ] as const)('sorts by %s without changing the input', (key, ids) => {
    const input = [samplePokemon[1], samplePokemon[0], samplePokemon[2]];
    const sorted = applySort(input, key, 'asc', new Set([152]));
    expect(sorted.map((p) => p.id)).toEqual(ids);
    expect(input.map((p) => p.id)).toEqual([4, 1, 152]);
  });

  it('uses regional positions from either representation and puts missing entries last', () => {
    for (const positions of [
      { 152: 1, 1: 2 },
      new Map([
        [152, 1],
        [1, 2],
      ]),
    ]) {
      const sorted = applySort(samplePokemon, 'regional-dex', 'asc', new Set(), positions);
      expect(sorted.map((p) => p.id)).toEqual([152, 1, 4]);
    }
  });
});
