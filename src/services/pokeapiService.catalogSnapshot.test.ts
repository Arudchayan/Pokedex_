import { readFileSync } from 'node:fs';
import { get, set } from 'idb-keyval';
import { afterEach, expect, it, vi } from 'vitest';
import { CATALOG_SNAPSHOT_DATE, MAX_POKEMON_ID } from '../constants';
import { fetchCatalogSnapshot } from './pokeapiService';

const path = `/catalog/${CATALOG_SNAPSHOT_DATE}.ndjson`;
const text = readFileSync(`public${path}`, 'utf8');

afterEach(() => {
  vi.unstubAllGlobals();
});

it('loads all 1,025 ordered rows without replacing the live catalog or its timestamp', async () => {
  const key = 'pokedex_master_list_v3';
  await set(key, ['previous catalog']);
  await set(`${key}_timestamp`, 123);
  const fetch = vi.fn().mockResolvedValue(new Response(text));
  vi.stubGlobal('fetch', fetch);
  const list = await fetchCatalogSnapshot(new AbortController().signal);
  expect(fetch).toHaveBeenCalledWith(
    path,
    expect.objectContaining({
      credentials: 'same-origin',
      mode: 'same-origin',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
    })
  );
  expect(list).toHaveLength(1025);
  expect(list.map(({ id }) => id)).toEqual(Array.from({ length: MAX_POKEMON_ID }, (_, i) => i + 1));
  expect(list[0]).toMatchObject({ name: 'bulbasaur', types: ['grass', 'poison'], bst: 318 });
  expect(list[436].abilities).toEqual(['levitate', 'heatproof', 'heavy-metal']);
  expect(list[1024].name).toBe('pecharunt');
  expect(list.every((entry) => entry.stats.length === 6 && entry.abilities.length > 0)).toBe(true);
  expect(await get(key)).toEqual(['previous catalog']);
  expect(await get(`${key}_timestamp`)).toBe(123);
});

it.each([
  'truncated',
  'duplicate',
  'unsafe',
  'wrong order',
  'non-JSON',
  'unavailable',
  'repeated stat',
  'invalid stat',
  'unknown type',
  'missing ability',
])('rejects a %s snapshot', async (fault) => {
  const lines = text.trim().split('\n');
  if (fault === 'truncated') lines.pop();
  if (fault === 'duplicate') lines[1] = lines[0];
  if (fault === 'unsafe') lines[0] = lines[0].replace('bulbasaur', '<bulbasaur>');
  if (fault === 'repeated stat') lines[0] = lines[0].replace('"hp"', '"speed"');
  if (fault === 'invalid stat') lines[0] = lines[0].replace('"base_stat":45', '"base_stat":-1');
  if (fault === 'unknown type') lines[0] = lines[0].replace('"grass"', '"unknown"');
  if (fault === 'missing ability') lines[0] = lines[0].replace('"overgrow"', 'null');
  if (fault === 'wrong order') [lines[0], lines[1]] = [lines[1], lines[0]];
  if (fault === 'non-JSON') lines[0] = '<html>';
  const response = new Response(lines.join('\n'), {
    status: fault === 'unavailable' ? 404 : 200,
  });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
  await expect(fetchCatalogSnapshot(new AbortController().signal)).rejects.toThrow();
});
