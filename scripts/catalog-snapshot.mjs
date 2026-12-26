// Run from the repository root. A saved GraphQL response may be used to avoid another live query.
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const date = process.argv[2];
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Use YYYY-MM-DD for the capture date');
const query = await readFile('src/graphql/fetchAllPokemon.graphql', 'utf8');
const limit = 1025;
const response = process.argv[3]
  ? JSON.parse(await readFile(process.argv[3], 'utf8'))
  : await fetch('https://graphql.pokeapi.co/v1beta2', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables: { limit } }),
      signal: AbortSignal.timeout(30000),
    }).then((result) => {
      if (!result.ok) throw new Error(`PokéAPI returned ${result.status}`);
      return result.json();
    });
const rows = response.data?.pokemon;
if (
  response.errors ||
  !Array.isArray(rows) ||
  rows.length !== limit ||
  rows.some((row, index) => row.id !== index + 1 || row.pokemonstats.length !== 6)
) {
  throw new Error('Expected the complete National Dex in ascending order');
}
await mkdir('public/catalog', { recursive: true });
await writeFile(
  `public/catalog/${date}.ndjson`,
  rows.map((row) => JSON.stringify(row)).join('\n') + '\n',
  { flag: 'wx' }
);
