import type { BrowserContext } from '@playwright/test';

export function species(id: number, name: string, ability: string, ...types: string[]) {
  return {
    id,
    name,
    pokemontypes: types.map((name) => ({ type: { name } })),
    pokemonabilities: [{ ability: { name: ability } }],
    pokemonspecy: { pokemonspeciesflavortexts: [{ flavor_text: `${name} description` }] },
    pokemonstats: ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed'].map(
      (name) => ({ stat: { name }, base_stat: 60 })
    ),
  };
}

const pokemon = [
  species(1, 'bulbasaur', 'overgrow', 'grass', 'poison'),
  species(4, 'charmander', 'blaze', 'fire'),
  species(6, 'charizard', 'blaze', 'fire', 'flying'),
  species(7, 'squirtle', 'torrent', 'water'),
  species(25, 'pikachu', 'static', 'electric'),
];

// Page routes take precedence, so outage and layout tests can supply their own responses.
export async function mockPokeApi(context: BrowserContext, appOrigin: string) {
  const external = (url: URL) => url.origin !== appOrigin;
  await context.route(external, async (route) => {
    const request = route.request();
    if (request.url() !== 'https://graphql.pokeapi.co/v1beta2' || request.method() !== 'POST') {
      return route.abort();
    }
    const { query, variables } = request.postDataJSON();
    const respond = (data: unknown) => route.fulfill({ json: { data } });
    switch (query.match(/\bquery\s+(\w+)/)?.[1]) {
      case 'fetchAllPokemon':
        return respond({ pokemon });
      case 'getRegionalDex':
        return respond({
          pokemondexnumber: pokemon.map(({ id }) => ({
            pokedex_number: id,
            pokemon_species_id: id,
          })),
        });
      case 'getPokemonDetails':
        return respond({
          pokemonspecies: pokemon
            .filter(({ id }) => id === variables.id)
            .map((form) => ({
              id: form.id,
              name: form.name,
              ...form.pokemonspecy,
              pokemonspeciesnames: [{ genus: 'Test Pokémon' }],
              pokemons: [{ ...form, height: 4, weight: 60, is_default: true, pokemonsprites: [] }],
            })),
        });
      case 'getPokemonMoves':
        return respond({ pokemon: [{ pokemonmoves: [] }] });
      case 'getEncounterLocations':
        return respond({ encounter: [] });
      default:
        return route.abort();
    }
  });
}
