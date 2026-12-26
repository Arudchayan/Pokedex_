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

export function catalog(overrides: ReturnType<typeof species>[] = []) {
  const rows = Array.from({ length: 1025 }, (_, i) =>
    species(i + 1, `entry-${i + 1}`, 'pressure', 'normal')
  );
  for (const row of overrides) rows[row.id - 1] = row;
  return rows;
}

export function cachedCatalog() {
  return catalog().map(({ id, name, pokemonstats, pokemonabilities, pokemontypes }) => ({
    id,
    name,
    imageUrl: '',
    shinyImageUrl: '',
    flavorText: '',
    stats: pokemonstats.map(({ stat, base_stat }) => ({ name: stat.name, value: base_stat })),
    abilities: pokemonabilities.map(({ ability }) => ability.name),
    types: pokemontypes.map(({ type }) => type.name),
  }));
}
