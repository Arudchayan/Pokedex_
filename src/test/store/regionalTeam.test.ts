import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import LZString from 'lz-string';
import { usePokemonStore as store, useTeamPokemon } from '../../store/usePokemonStore';
import { buildPersistenceData, parsePersistenceBackup } from '../../utils/persistenceSchema';
import { exportToShowdown, importFromShowdown } from '../../utils/teamExport';
import { compressTeam, decompressTeam, resolveCompressedTeam } from '../../utils/urlCompression';
import { validateSavedTeam } from '../../utils/teamStorage';

const base = {
  id: 26,
  name: 'raichu',
  types: ['electric'],
  abilities: ['static'],
  stats: [],
  imageUrl: '/26.png',
  shinyImageUrl: '/shiny/26.png',
  flavorText: '',
};
const text = 'Raichu-Alola @ Specs\nAbility: Surge Surfer\nShiny: Yes\n- Psychic';
const [regional] = importFromShowdown(text, [base]);

beforeEach(() => {
  store.setState({ ...store.getInitialState(), masterPokemonList: [base] });
});

it('retains the variety through slot edits, history, saved teams, reload, links and backup', async () => {
  store.getState().addToTeam(regional);
  store.getState().updateTeamMember(26, { selectedItem: 'Berry' });
  store.getState().undo();
  expect(store.getState().teamCustomizations[26]).toMatchObject({
    formId: 10100,
    selectedItem: 'Specs',
  });
  store.getState().redo();
  expect(store.getState().teamCustomizations[26]).toMatchObject({
    formId: 10100,
    selectedItem: 'Berry',
  });
  store.getState().undo();
  expect(
    await store.getState().saveTeamEntry({ id: 'a', name: 'test', updatedAt: 1, team: [regional] })
  ).toBe(true);
  const saved = localStorage.getItem('pokedex-storage')!;
  store.setState({ team: [], teamCustomizations: {}, savedTeams: [] });
  localStorage.setItem('pokedex-storage', saved);
  await store.persist.rehydrate();
  const { result } = renderHook(useTeamPokemon);
  const savedTeam = store.getState().savedTeams[0].team;
  const linked = decompressTeam(compressTeam(result.current), [base]);
  const backup = buildPersistenceData({ team: result.current, favorites: [], theme: 'dark' });
  const parsed = parsePersistenceBackup(JSON.stringify(backup));
  if (!parsed.ok) throw Error(parsed.error);
  for (const team of [result.current, savedTeam, linked, parsed.backup.team]) {
    expect(team[0]).toMatchObject({
      id: 26,
      formId: 10100,
      name: 'raichu-alola',
      types: ['electric', 'psychic'],
      abilities: ['surge-surfer'],
      imageUrl: expect.stringContaining('/shiny/10100.png'),
    });
    expect(team[0].stats.map((s) => s.value)).toEqual([60, 85, 50, 95, 85, 110]);
    expect(exportToShowdown(team)).toBe(text);
  }
  act(() => store.getState().setTeam([base]));
  expect(exportToShowdown(result.current)).toBe('Raichu');
  act(() => store.getState().setTeam(savedTeam));
  expect(exportToShowdown(result.current)).toBe(text);
});

it.each([10103, 99999, '10100', null])('rejects invalid form references: %j', (formId) => {
  const encoded = LZString.compressToEncodedURIComponent(JSON.stringify([{ id: 26, f: formId }]));
  expect(decompressTeam(encoded, [base])).toEqual([]);
  const team = [{ ...regional, formId }];
  expect(validateSavedTeam({ id: 'a', name: 'a', team })).toBeNull();
  const backup = buildPersistenceData({ team: [], favorites: [], theme: 'dark' });
  expect(parsePersistenceBackup(JSON.stringify({ ...backup, team })).ok).toBe(false);
});

it('rejects mixed unsupported or duplicate varieties before replacing a team', () => {
  const backup = buildPersistenceData({ team: [base, regional], favorites: [], theme: 'dark' });
  expect(parsePersistenceBackup(JSON.stringify(backup)).ok).toBe(false);
  const error = vi.fn();
  expect(importFromShowdown('Raichu\n\nRaichu-Mega', [base], error)).toEqual([]);
  expect(error).toHaveBeenCalledWith(expect.stringMatching(/not recognized/));
  expect(importFromShowdown('Raichu\n\nRaichu-Alola', [base], error)).toEqual([]);
  expect(error).toHaveBeenCalledWith(expect.stringMatching(/duplicate species/));
});

it('never exports a corrupted persisted variety as the base species', async () => {
  const edits = {
    selectedMoves: ['Psychic'],
    selectedItem: 'Specs',
    evs: { speed: 252 },
    ivs: { attack: 0 },
  };
  store.setState({
    team: [26],
    teamCustomizations: { 26: { ...edits, formId: 10103, imageUrl: 'javascript:bad' } },
  });
  await store.persist.rehydrate();
  store.getState().updateTeamMember(26, { selectedNature: 'Timid' });
  await store.persist.rehydrate();
  const { result } = renderHook(useTeamPokemon);
  expect(result.current[0]).toMatchObject({
    ...edits,
    selectedNature: 'Timid',
    detailsUnavailable: true,
    imageUrl: '',
  });
  expect(exportToShowdown(result.current)).toBe('#26 (details unavailable)');
  expect(() => compressTeam(result.current)).toThrow(/unsupported/i);
});

it('retries absent catalog entries but rejects malformed varieties immediately', () => {
  const missing = { ...base, id: 1, name: 'bulbasaur' };
  const valid = compressTeam([missing, regional]);
  expect(resolveCompressedTeam(valid, [base])).toBeNull();
  expect(resolveCompressedTeam(valid, [missing, base])?.[1]).toMatchObject({ formId: 10100 });
  const invalid = LZString.compressToEncodedURIComponent(
    JSON.stringify([{ id: 1 }, { id: 26, f: 10103 }])
  );
  expect(resolveCompressedTeam(invalid, [base])).toEqual([]);
});

it.each([
  [555, 'darmanitan-standard', 10177, 'Darmanitan-Galar', ['ice']],
  [128, 'tauros', 10250, 'Tauros-Paldea-Combat', ['fighting']],
  [128, 'tauros', 10251, 'Tauros-Paldea-Blaze', ['fighting', 'fire']],
  [128, 'tauros', 10252, 'Tauros-Paldea-Aqua', ['fighting', 'water']],
] as const)(
  'round-trips variety %i %s %i using Showdown names',
  (id, name, formId, label, types) => {
    const list = [{ ...base, id, name }];
    const team = importFromShowdown(label, list, vi.fn());
    expect(team[0]).toMatchObject({ id, formId, types });
    expect(exportToShowdown(decompressTeam(compressTeam(team), list))).toBe(label);
  }
);
