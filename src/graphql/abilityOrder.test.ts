import { stripIgnoredCharacters } from 'graphql';
import { expect, it } from 'vitest';
import catalog from './fetchAllPokemon.graphql?raw';
import details from './getPokemonDetails.graphql?raw';

it.each([
  ['catalog', catalog],
  ['details', details],
])('requests abilities in slot order for the %s', (_, query) => {
  expect(stripIgnoredCharacters(query)).toContain('pokemonabilities(order_by:{slot:asc})');
});
