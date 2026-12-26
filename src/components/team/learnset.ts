import type { PokemonMove } from '../../types';

export const moveKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

export function indexLearnset(rows: PokemonMove[]) {
  const games = new Map<string, number | undefined>();
  const moves = new Map<string, { move: PokemonMove; games: Set<string> }>();
  for (const move of rows) {
    const key = moveKey(move.name);
    const entry = moves.get(key) ?? { move, games: new Set<string>() };
    moves.set(key, entry);
    if (move.versionGroup) {
      games.set(move.versionGroup, move.learnsetGeneration ?? games.get(move.versionGroup));
      entry.games.add(move.versionGroup);
    }
  }
  const options = [...moves.values()].sort((a, b) => a.move.name.localeCompare(b.move.name));
  const versions = [...games].sort(([a, x], [b, y]) => (y ?? 0) - (x ?? 0) || a.localeCompare(b));
  return { games, moves, options, versions };
}

export function learnsetWarnings(
  index: ReturnType<typeof indexLearnset>,
  selected: string[],
  game: string
) {
  const warnings: string[] = [];
  const unknown: string[] = [];
  const outside: string[] = [];
  const known: Set<string>[] = [];
  for (const name of selected) {
    const games = index.moves.get(moveKey(name))?.games;
    if (!games?.size) {
      unknown.push(name);
      continue;
    }
    known.push(games);
    if (game && !games.has(game)) outside.push(name);
  }

  if (known.length > 1 && !index.versions.some(([g]) => known.every((set) => set.has(g)))) {
    const generations = known.map((set) => new Set([...set].map((g) => index.games.get(g))));
    const mixed =
      !generations.some((set) => set.has(undefined)) &&
      ![...generations[0]].some((gen) => generations.every((set) => set.has(gen)));
    warnings.push(
      mixed
        ? 'Mixed-generation set: no generation lists all these moves.'
        : 'No single game group lists all these moves.'
    );
  }
  if (outside.length) warnings.push(`Outside this learnset: ${outside.join(', ')}.`);
  if (unknown.length) warnings.push(`Game availability unknown: ${unknown.join(', ')}.`);
  return warnings;
}
