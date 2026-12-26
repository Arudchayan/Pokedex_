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

  describe('evolution requirements', () => {
    const method = (name: string, extras: Record<string, unknown> = {}) => ({
      evolutiontrigger: { name },
      ...extras,
    });
    async function resolve(id: number, ...routes: ReturnType<typeof method>[]) {
      const species = makeSpecies({
        pokemons: [makePokemon({ is_default: true })],
        evolutionchain: {
          pokemonspecies: [
            { id: 1, name: 'base', evolves_from_species_id: null, pokemonevolutions: [] },
            { id, name: 'evolved', evolves_from_species_id: 1, pokemonevolutions: routes },
          ],
        },
      });
      mockFetchResponse({ pokemonspecies: [species] });
      const result = await fetchPokemonDetails(1);
      return result!.evolutionChain[1];
    }

    it('separates held and used items and merges equivalent version records', async () => {
      const item = { name: 'up-grade' };
      const result = await resolve(
        233,
        method('trade', { heldItem: item, versiongroup: { name: 'gold-silver' } }),
        method('use-item', { item, versiongroup: { name: 'legends-arceus' } }),
        method('trade', { heldItem: item, versiongroup: { name: 'diamond-pearl' } })
      );
      expect(result).toMatchObject({
        heldItem: 'up grade',
        trigger: 'trade',
        games: ['Gold / Silver', 'Diamond / Pearl'],
      });
      expect(result.alternatives).toHaveLength(1);
      expect(result.alternatives?.[0]).toMatchObject({
        item: 'up grade',
        trigger: 'use item',
        games: ['Legends: Arceus'],
      });
    });

    it('distinguishes Dusk Lycanroc from the original Sun and Moon forms', async () => {
      const common = { min_level: 25, versiongroup: { name: 'sun-moon' } };
      const result = await resolve(
        745,
        method('level-up', { ...common, targetForm: { name: 'lycanroc-midday' } }),
        method('level-up', {
          ...common,
          targetForm: { name: 'lycanroc-dusk' },
          sourceForm: { name: 'rockruff-own-tempo' },
        })
      );
      expect(result.games).toEqual(['Sun / Moon']);
      expect(result.alternatives?.[0]).toMatchObject({
        games: ['Ultra Sun / Ultra Moon'],
        conditions: ['From Rockruff Own Tempo', 'Form: Lycanroc Dusk'],
      });
    });

    it('keeps the BDSP location for Glaceon without recommending an unavailable stone', async () => {
      const bdsp = { name: 'brilliant-diamond-shining-pearl' };
      const item = { name: 'ice-stone' };
      const result = await resolve(
        471,
        method('use-item', { item, versiongroup: bdsp }),
        method('use-item', { item, versiongroup: { name: 'sword-shield' } }),
        method('level-up', { location: { name: 'sinnoh-route-217' }, versiongroup: bdsp })
      );
      expect(result.games).toEqual(['Sword / Shield']);
      expect(result.alternatives).toMatchObject([
        { location: 'Sinnoh Route 217', games: ['Brilliant Diamond / Shining Pearl'] },
      ]);
    });

    it('includes Beauty and Prism Scale without recommending a Meteorite', async () => {
      const result = await resolve(
        350,
        method('level-up', { min_beauty: 170 }),
        method('trade', { heldItem: { name: 'prism-scale' } }),
        method('trade', { heldItem: { name: 'meteorite' } })
      );
      expect(result.conditions).toContain('Beauty 170+');
      expect(result.alternatives).toHaveLength(1);
      expect(result.alternatives?.[0].heldItem).toBe('prism scale');
    });

    it('distinguishes form, friendship and required move type across games', async () => {
      const common = { sourceForm: { name: 'eevee' }, moveType: { name: 'fairy' } };
      const result = await resolve(
        700,
        method('level-up', { ...common, min_happiness: 160 }),
        method('level-up', { ...common, min_affection: 2 })
      );
      expect(result.minHappiness).toBe(160);
      expect(result.conditions).toEqual(['From Eevee', 'Knows a Fairy-type move']);
      expect(result.alternatives?.[0].conditions).toContain('Affection 2+');
    });

    it.each([
      [237, 'level-up', { relative_physical_stats: 0 }, 'Attack = Defense'],
      [107, 'level-up', { relative_physical_stats: -1 }, 'Attack < Defense'],
      [106, 'level-up', { relative_physical_stats: 1 }, 'Attack > Defense'],
      [226, 'level-up', { partySpecies: { name: 'remoraid' } }, 'Remoraid in party'],
      [589, 'trade', { tradeWith: { name: 'shelmet' } }, 'Trade for Shelmet'],
      [687, 'level-up', { turn_upside_down: true }, 'Turn the system upside down'],
      [475, 'use-item', { gender: { name: 'male' } }, 'Male'],
      [
        899,
        'agile-style-move',
        { usedmove: { name: 'psyshield-bash' }, min_move_count: 20 },
        'Use Psyshield Bash 20 times in Agile Style',
      ],
      [902, 'recoil-damage', { min_damage_taken: 294 }, 'Take 294+ recoil damage without fainting'],
      [964, 'level-up', { needs_multiplayer: true }, 'In a Union Circle'],
    ] as const)('keeps the additional condition for #%i', async (id, trigger, extra, expected) => {
      expect((await resolve(id, method(trigger, extra))).conditions).toContain(expected);
    });

    it('translates known spin requirements and treats unknown expressions only as data', async () => {
      const result = await resolve(
        869,
        method('spin', { condition_expression: 'SPIN_DIR 1 == SPIN_SEC 5 < &&' }),
        method('spin', { condition_expression: 'SPIN_SEC 10 >=' }),
        method('spin', { condition_expression: 'unknown' })
      );
      expect(result.trigger).toBe('Spin counterclockwise for under 5 seconds');
      expect(result.alternatives?.map((r) => r.trigger)).toEqual([
        'Spin either way for over 10 seconds',
        'Spin direction and duration depend on the form',
      ]);
    });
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
