import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchPokemonDetails, fetchPokemonMoves } from './pokeapiService';

const mockFetchResponse = (data: unknown) => {
  (globalThis.fetch as ReturnType<typeof vi.fn>) = vi.fn().mockResolvedValue(
    new Response(JSON.stringify({ data }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  );
};

const makePokemon = (overrides: Record<string, unknown>) => ({
  id: 1,
  name: 'testmon',
  height: 7,
  weight: 69,
  is_default: false,
  pokemonsprites: [
    {
      sprites: JSON.stringify({
        front_default: 'front.png',
        front_shiny: 'front-shiny.png',
        other: {
          'official-artwork': {
            front_default: 'official.png',
            front_shiny: 'official-shiny.png',
          },
        },
        versions: {
          'generation-v': {
            'black-white': {
              animated: {
                front_default: 'anim.gif',
                front_shiny: 'anim-shiny.gif',
              },
            },
          },
        },
      }),
    },
  ],
  pokemontypes: [{ type: { name: 'grass' } }],
  pokemonstats: [{ base_stat: 50, stat: { name: 'hp' } }],
  pokemonabilities: [{ ability: { name: 'overgrow' } }],
  ...overrides,
});

const makeSpecies = (overrides: Record<string, unknown>) => ({
  id: 1,
  name: 'testmon',
  capture_rate: 45,
  base_happiness: 70,
  gender_rate: 4,
  pokemoncolor: { name: 'green' },
  pokemonhabitat: { name: 'forest' },
  pokemonspeciesnames: [{ genus: 'Seed Pokemon' }],
  growthrate: { name: 'medium-slow' },
  pokemonshape: { name: 'quadruped' },
  pokemonegggroups: [{ egggroup: { name: 'monster' } }],
  evolutionchain: {
    pokemonspecies: [],
  },
  pokemonspeciesflavortexts: [{ flavor_text: 'A test pokemon.' }],
  pokemons: [],
  ...overrides,
});

describe('pokeapiService transformations', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('uses generic URL construction independent of sprite data validity', async () => {
    const defaultPokemon = makePokemon({
      id: 25,
      name: 'pikachu',
      is_default: true,
      pokemonsprites: [{ sprites: '{not-json}' }],
    });

    const species = makeSpecies({
      name: 'pikachu',
      pokemons: [defaultPokemon],
    });

    mockFetchResponse({ pokemonspecies: [species] });

    const result = await fetchPokemonDetails(25);

    const genericOfficial =
      'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png';
    const genericShinyOfficial =
      'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/shiny/25.png';
    const showdown = 'https://play.pokemonshowdown.com/sprites/ani/pikachu.gif';
    const shinyShowdown = 'https://play.pokemonshowdown.com/sprites/ani-shiny/pikachu.gif';

    expect(result?.imageUrl).toBe(showdown);
    expect(result?.detailImageUrl).toBe(genericOfficial);
    expect(result?.shinyImageUrl).toBe(shinyShowdown);
    expect(result?.shinyDetailImageUrl).toBe(genericShinyOfficial);
  });

  it('selects the default form for stats and typing', async () => {
    const altForm = makePokemon({
      id: 10,
      name: 'testmon-alt',
      is_default: false,
      height: 4,
      weight: 40,
      pokemontypes: [{ type: { name: 'water' } }],
    });

    const defaultForm = makePokemon({
      id: 11,
      name: 'testmon-mega',
      is_default: true,
      height: 12,
      weight: 250,
      pokemontypes: [{ type: { name: 'fire' } }],
    });

    const species = makeSpecies({
      name: 'testmon',
      pokemons: [altForm, defaultForm],
    });

    mockFetchResponse({ pokemonspecies: [species] });

    const result = await fetchPokemonDetails(11);

    expect(result?.types).toEqual(['fire']);
    expect(result?.height).toBe(12);
    expect(result?.weight).toBe(250);
  });

  it('maps evolution chain entries and handles special trigger rules', async () => {
    const baseSpecies = {
      id: 100,
      name: 'base',
      evolves_from_species_id: null,
      pokemons: [{ pokemonsprites: [{ sprites: undefined }] }],
      pokemonevolutions: [
        {
          min_level: null,
          min_happiness: null,
          evolutiontrigger: { name: 'level-up' },
          item: null,
          move: null,
          time_of_day: null,
          location: null,
        },
      ],
    };

    const evolvedSpecies = {
      id: 101,
      name: 'evolved',
      evolves_from_species_id: 100,
      pokemons: [{ pokemonsprites: [{ sprites: undefined }] }],
      pokemonevolutions: [
        {
          min_level: null,
          min_happiness: null,
          evolutiontrigger: { name: 'level-up' },
          item: null,
          move: null,
          time_of_day: null,
          location: null,
        },
      ],
    };

    const defaultPokemon = makePokemon({
      id: 100,
      name: 'base',
      is_default: true,
    });

    const species = makeSpecies({
      name: 'base',
      pokemons: [defaultPokemon],
      evolutionchain: {
        pokemonspecies: [baseSpecies, evolvedSpecies],
      },
    });

    mockFetchResponse({ pokemonspecies: [species] });

    const result = await fetchPokemonDetails(100);

    expect(result?.evolutionChain).toHaveLength(2);
    expect(result?.evolutionChain[1]).toMatchObject({
      id: 101,
      name: 'evolved',
      trigger: 'Special Condition',
      evolvesFromId: 100,
    });
  });

  it('returns empty moves from details (moves load via fetchPokemonMoves)', async () => {
    const defaultPokemon = makePokemon({
      id: 200,
      name: 'move-mon',
      is_default: true,
    });

    const species = makeSpecies({
      name: 'move-mon',
      pokemons: [defaultPokemon],
    });

    mockFetchResponse({ pokemonspecies: [species] });

    const result = await fetchPokemonDetails(200);
    expect(result?.moves).toEqual([]);
  });

  it('normalizes move names and learn methods via fetchPokemonMoves', async () => {
    mockFetchResponse({
      pokemon: [
        {
          id: 200,
          pokemonmoves: [
            {
              level: 1,
              versiongroup: { name: 'red-blue', generation_id: 1 },
              movelearnmethod: { name: 'level-up' },
              move: {
                name: 'solar-beam',
                power: 120,
                accuracy: 100,
                pp: 10,
                priority: null,
                type: { name: 'grass' },
                movedamageclass: null,
              },
            },
          ],
        },
      ],
    });

    const result = await fetchPokemonMoves(200);

    expect(result[0]).toMatchObject({
      name: 'solar beam',
      learnMethod: 'level up',
      damageClass: 'status',
      priority: 0,
      versionGroup: 'red blue',
      learnsetGeneration: 1,
    });
  });

  it('cleans flavor text using the constant regex', async () => {
    const defaultPokemon = makePokemon({ id: 1, name: 'bulbasaur', is_default: true });
    const species = makeSpecies({
      name: 'bulbasaur',
      pokemons: [defaultPokemon],
      pokemonspeciesflavortexts: [{ flavor_text: 'A strange\nseed was\fplanted on its\nback.' }],
    });

    mockFetchResponse({ pokemonspecies: [species] });

    const result = await fetchPokemonDetails(1);
    expect(result?.flavorText).toBe('A strange seed was planted on its back.');
  });
});
