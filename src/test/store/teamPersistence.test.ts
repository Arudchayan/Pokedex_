import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePokemonStoreEffects } from '../../hooks/usePokemonStoreEffects';
import { UI_CONSTANTS } from '../../constants';
import {
  usePokemonStore as store,
  useStorageConflict,
  useStorageUnavailable,
  useStorageRecovery,
  isSnapshotDurable,
  recoverStorage,
} from '../../store/usePokemonStore';
import { compressTeam, decompressTeam } from '../../utils/urlCompression';
import { parsePersistenceBackup, PERSISTENCE_VERSION } from '../../utils/persistenceSchema';
import LZString from 'lz-string';

const list = [1, 25].map((id) => ({
  id,
  name: `Pokemon ${id}`,
  types: [],
  stats: [],
  abilities: [],
  flavorText: '',
  imageUrl: `/sprite/${id}`,
  shinyImageUrl: `/shiny/${id}`,
}));
const edits = {
  selectedMoves: ['thunderbolt'],
  selectedItem: 'Light Ball',
  evs: { speed: 252 },
  ivs: { attack: 0 },
};

describe('team link hydration and migration', () => {
  const canExit = () => window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
  beforeEach(async () => {
    store.setState({ ...store.getInitialState(), team: [], teamCustomizations: {} });
    localStorage.clear();
    await store.persist.rehydrate();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    history.replaceState(null, '', '/');
  });

  it.each([
    { types: Array(33).fill('grass') },
    { abilities: Array(33).fill('overgrow') },
    { stats: Array(17).fill({ name: 'hp', value: 1 }) },
    { evs: Object.fromEntries(Array.from({ length: 17 }, (_, i) => [String(i), 1])) },
    { ivs: { speed: NaN } },
  ])('keeps existing backup data exportable after rejecting %o', async (fields) => {
    const tab = store.getState();
    const saved = { id: 'original', name: 'Original', team: list, updatedAt: 1 };
    expect(await tab.saveTeamEntry(saved)).toBe(true);
    tab.toggleFavorite(25);
    const team = [{ ...list[0], ...fields }];
    expect(tab.setTeam(team)).toBe(false);
    expect(await tab.saveTeamEntry({ ...saved, id: 'bad', team })).toBe(false);
    const { favorites, savedTeams } = store.getState();
    expect(savedTeams).toEqual([saved]);
    expect([...favorites]).toEqual([25]);
    expect(
      parsePersistenceBackup(
        JSON.stringify({
          version: PERSISTENCE_VERSION,
          team: [],
          favorites: [...favorites],
          savedTeams,
          theme: 'dark',
          timestamp: new Date().toISOString(),
        })
      ).ok
    ).toBe(true);
  });

  it('refuses unsupported moves before a link, edit or saved roster can block backup', async () => {
    const selectedMoves = Array(33).fill('tackle');
    const link = LZString.compressToEncodedURIComponent(
      JSON.stringify([{ id: 1, m: selectedMoves }])
    );
    expect(decompressTeam(link, list)).toEqual([]);
    const roster = [{ ...list[0], selectedMoves }];
    expect(() => compressTeam(roster)).toThrow();
    const tab = store.getState();
    tab.setTeam(list);
    expect(tab.setTeam(roster)).toBe(false);
    expect(tab.updateTeamMember(1, { selectedMoves })).toBe(false);
    expect(await tab.saveTeamEntry({ id: 'bad', name: 'Bad', updatedAt: 1, team: roster })).toBe(
      false
    );
    expect(store.getState().team).toEqual([1, 25]);
    expect(store.getState().savedTeams).toEqual([]);
  });

  it('round-trips the supported move-list boundary from a link through save and restore', async () => {
    const selectedMoves = Array(32).fill('tackle');
    const team = decompressTeam(compressTeam([{ ...list[0], selectedMoves }]), list);
    const tab = store.getState();
    expect(tab.setTeam(team)).toBe(true);
    expect(await tab.saveTeamEntry({ id: 'ok', name: 'Test', updatedAt: 1, team })).toBe(true);
    const parsed = parsePersistenceBackup(
      JSON.stringify({
        version: PERSISTENCE_VERSION,
        team,
        favorites: [25],
        savedTeams: store.getState().savedTeams,
        theme: 'dark',
        timestamp: new Date().toISOString(),
      })
    );
    if (!parsed.ok) throw new Error(parsed.error);
    tab.clearTeam();
    expect(await tab.restoreBackup(parsed.backup)).toBe(true);
    expect(store.getState().teamCustomizations[1].selectedMoves).toEqual(selectedMoves);
    expect(store.getState().savedTeams[0].team[0].selectedMoves).toEqual(selectedMoves);
    expect(store.getState().favorites.has(25)).toBe(true);
  });

  const collection = JSON.stringify({
    version: 1,
    state: {
      team: [1],
      setReload: null,
      saveTeamEntry: false,
      savedTeams: Array.from({ length: 50 }, (_, i) => ({
        id: String(i),
        name: `Team ${i}`,
        team: list,
        updatedAt: 1,
      })),
    },
  });

  it.each([
    JSON.stringify({
      version: 1,
      state: { team: [1], teamCustomizations: { 1: { selectedMoves: Array(33).fill('tackle') } } },
    }),
    JSON.stringify({
      version: 1,
      state: {
        savedTeams: [
          {
            id: 'old',
            name: 'Old',
            updatedAt: 1,
            team: [{ ...list[0], selectedMoves: Array(33).fill('tackle') }],
          },
        ],
      },
    }),
    collection + '!',
    'null',
    '{}',
    '{"version":1,"state":[]}',
    '{"version":1,"state":null}',
    '{"version":1,"state":{"savedTeams":{}}}',
    '{"state":{"team":[]}}',
    '{"version":"1","state":{"team":[]}}',
    '{"version":2,"state":{"team":[1]}}',
  ])('blocks startup, edit, explicit save and clear on unreadable snapshot %#', async (raw) => {
    localStorage.setItem('pokedex-storage', raw);
    const write = vi.spyOn(localStorage, 'setItem');
    await store.persist.rehydrate();
    expect(store.persist.hasHydrated()).toBe(false);
    expect(useStorageRecovery.getState()?.original).toBe(raw);
    const tab = store.getState();
    tab.setReload(async () => {});
    tab.setTheme('light');
    tab.toggleFavorite(1);
    expect(tab.setTeam(list)).toBe(false);
    expect(await tab.saveTeamEntry({ id: 'a', name: 'A', team: list, updatedAt: 1 })).toBe(false);
    expect(
      await tab.restoreBackup({
        team: [],
        favorites: [],
        savedTeams: [],
        theme: 'dark',
        timestamp: '',
      })
    ).toBe(false);
    await store.persist.clearStorage();
    await store.persist.rehydrate();
    expect(write).not.toHaveBeenCalled();
    expect(localStorage.getItem('pokedex-storage')).toBe(raw);
  });

  describe.each([0, 1])('v%i collection normalization', (version) => {
    it.each([
      { team: [1, '25'] },
      { team: [{ id: 1 }, { id: null }] },
      { team: [1, 2, 3, 4, 5, 6, 7] },
      { favorites: [1, '25'] },
      { favorites: [1, -2] },
    ])('refuses destructive roster or favorite normalization (%#)', async (state) => {
      const original = JSON.stringify({ version, state });
      localStorage.setItem('pokedex-storage', original);
      const write = vi.spyOn(localStorage, 'setItem');
      await store.persist.rehydrate();
      expect(useStorageRecovery.getState()?.original).toBe(original);
      store.getState().setReload(async () => {});
      store.getState().setTheme('light');
      store.getState().toggleFavorite(1);
      await store.persist.clearStorage();
      expect(write).not.toHaveBeenCalled();
      expect(localStorage.getItem('pokedex-storage')).toBe(original);
    });

    it('keeps one verified original when converting historical records', async () => {
      const original = JSON.stringify({
        version,
        state: { team: [{ ...list[1], ...edits }], achievements: { old: 'unknown' } },
      });
      localStorage.setItem('pokedex-storage', original);
      const write = vi.spyOn(localStorage, 'setItem');
      await store.persist.rehydrate();
      expect(store.getState().team).toEqual([25]);
      expect(store.getState().teamCustomizations[25]).toMatchObject(edits);
      if (version === 1) expect(write).not.toHaveBeenCalled();
      store.getState().toggleFavorite(1);
      store.getState().toggleFavorite(25);
      const copies = write.mock.calls.filter(([key]) =>
        key.startsWith('pokedex-storage:recovery:')
      );
      expect(copies).toHaveLength(1);
      expect(write.mock.calls[0]).toEqual(copies[0]);
      expect(localStorage.getItem(copies[0][0])).toBe(original);
      expect(JSON.parse(localStorage.getItem('pokedex-storage')!).state.team).toEqual([25]);
    });

    it('leaves the original in place when the backup cannot be verified', async () => {
      const original = JSON.stringify({ version, state: { team: [1], gameStats: { bad: null } } });
      localStorage.setItem('pokedex-storage', original);
      vi.spyOn(localStorage, 'setItem').mockImplementationOnce(() => {});
      await store.persist.rehydrate();
      if (version === 1) store.getState().toggleFavorite(1);
      await waitFor(() => expect(useStorageUnavailable.getState()).toBe(true));
      expect(localStorage.getItem('pokedex-storage')).toBe(original);
    });

    const valid = { id: 'a', name: 'A', team: list, updatedAt: 1 };
    it.each([
      { id: 'b', team: list },
      { ...valid, id: 'b', team: [list[0], { id: 25 }] },
      { ...valid, id: 'b', team: [list[0], { ...list[1], formId: 10100 }] },
      { ...valid, id: 'b', team: Array(UI_CONSTANTS.MAX_TEAM_SIZE + 1).fill(list[0]) },
    ])('protects the complete original if a team or member would be dropped (%#)', async (bad) => {
      const original = JSON.stringify({ version, state: { team: [1], savedTeams: [valid, bad] } });
      localStorage.setItem('pokedex-storage', original);
      const write = vi.spyOn(localStorage, 'setItem');
      await store.persist.rehydrate();
      expect(useStorageRecovery.getState()).toEqual({ original, repaired: null });
      store.getState().setReload(async () => {});
      store.getState().setTheme('light');
      expect(await store.getState().saveTeamEntry(valid)).toBe(false);
      await store.persist.rehydrate();
      expect(write).not.toHaveBeenCalled();
      expect(localStorage.getItem('pokedex-storage')).toBe(original);
    });
  });

  it('reuses the verified copy when retrying a failed replacement', async () => {
    const original = JSON.stringify({ version: 1, state: { team: list } });
    localStorage.setItem('pokedex-storage', original);
    await store.persist.rehydrate();
    const set = localStorage.setItem.bind(localStorage);
    const write = vi
      .spyOn(localStorage, 'setItem')
      .mockImplementationOnce(set)
      .mockImplementationOnce(() => {
        throw new DOMException('Full', 'QuotaExceededError');
      });
    const entry = { id: 'a', name: 'A', team: list, updatedAt: 1 };
    expect(await store.getState().saveTeamEntry(entry)).toBe(false);
    expect(localStorage.getItem('pokedex-storage')).toBe(original);
    expect(await store.getState().saveTeamEntry(entry)).toBe(true);
    const copies = write.mock.calls.filter(([key]) => key.startsWith('pokedex-storage:recovery:'));
    expect(copies).toHaveLength(1);
    expect(localStorage.getItem(copies[0][0])).toBe(original);
  });

  it('allows edits in memory after a failed read until a successful rehydration', async () => {
    localStorage.setItem('pokedex-storage', collection);
    vi.spyOn(localStorage, 'getItem').mockImplementationOnce(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    const write = vi.spyOn(localStorage, 'setItem');
    const remove = vi.spyOn(localStorage, 'removeItem');
    await store.persist.rehydrate();
    expect(useStorageRecovery.getState()).toBeNull();
    expect(useStorageUnavailable.getState()).toBe(true);
    const tab = store.getState();
    tab.setReload(async () => {});
    tab.setSearchTerm('pikachu');
    expect(canExit()).toBe(true);
    expect(isSnapshotDurable()).toBe(false);
    expect(tab.setTeam(list)).toBe(true);
    expect(canExit()).toBe(false);
    vi.spyOn(localStorage, 'getItem').mockImplementationOnce(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    await store.persist.rehydrate();
    expect(canExit()).toBe(false);
    expect(store.getState()).toMatchObject({ searchTerm: 'pikachu', team: [1, 25] });
    expect(await tab.saveTeamEntry({ id: 'a', name: 'A', team: list, updatedAt: 1 })).toBe(false);
    await store.persist.clearStorage();
    expect(write).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
    expect(localStorage.getItem('pokedex-storage')).toBe(collection);
    await store.persist.rehydrate();
    expect(useStorageUnavailable.getState()).toBe(false);
    expect(store.getState().savedTeams).toHaveLength(50);
  });

  it('keeps edits protected when a blocked read retries against empty storage', async () => {
    vi.spyOn(localStorage, 'getItem').mockImplementationOnce(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    await store.persist.rehydrate();
    const tab = store.getState();
    tab.setTeam(list);
    await store.persist.rehydrate();
    expect(store.getState().team).toEqual([1, 25]);
    expect(localStorage.getItem('pokedex-storage')).toBeNull();
    expect(isSnapshotDurable()).toBe(false);
    expect(canExit()).toBe(false);
    expect(await tab.saveTeamEntry({ id: 'a', name: 'A', team: list, updatedAt: 1 })).toBe(true);
    expect(JSON.parse(localStorage.getItem('pokedex-storage')!).state.team).toEqual([1, 25]);
    expect(isSnapshotDurable()).toBe(true);
    expect(canExit()).toBe(true);
  });

  it('salvages valid legacy members while retaining the separate source', async () => {
    const raw = JSON.stringify([{ id: 'a', name: 'A', team: [list[0], { id: 25 }] }]);
    localStorage.setItem('pokedex_saved_teams', raw);
    await store.persist.rehydrate();
    expect(useStorageRecovery.getState()).toBeNull();
    expect(store.getState().savedTeams[0].team).toMatchObject([{ id: 1 }]);
    store.getState().toggleFavorite(25);
    expect(localStorage.getItem('pokedex_saved_teams')).toBe(raw);
  });

  it('repairs all 50 teams without hydrating persisted actions and resumes saving', async () => {
    localStorage.setItem('pokedex-storage', collection + '!');
    await store.persist.rehydrate();
    expect(await recoverStorage(useStorageRecovery.getState()!, 'repair')).toBe(true);
    expect(localStorage.getItem('pokedex-storage')).toBe(collection);
    await store.persist.rehydrate();
    expect(useStorageRecovery.getState()).toBeNull();
    expect(store.getState().savedTeams).toHaveLength(50);
    expect(store.getState().saveTeamEntry).toBeTypeOf('function');
    store.getState().setReload(async () => {});
    store.getState().toggleFavorite(25);
    expect(JSON.parse(localStorage.getItem('pokedex-storage')!).state.favorites).toContain(25);
  });

  it('protects a readable snapshot if hydration fails during merge', async () => {
    localStorage.setItem('pokedex-storage', collection);
    const { merge } = store.persist.getOptions();
    store.persist.setOptions({
      merge: () => {
        throw new Error('merge failed');
      },
    });
    try {
      await store.persist.rehydrate();
      store.getState().setReload(async () => {});
      store.getState().setTheme('light');
      expect(useStorageRecovery.getState()?.original).toBe(collection);
      expect(localStorage.getItem('pokedex-storage')).toBe(collection);
    } finally {
      store.persist.setOptions({ merge });
    }
  });

  it('keeps the exact original on reset and waits for fresh hydration', async () => {
    localStorage.setItem('pokedex-storage', '{');
    await store.persist.rehydrate();
    const write = vi.spyOn(localStorage, 'setItem');
    expect(await recoverStorage(useStorageRecovery.getState()!, 'reset')).toBe(true);
    const key = write.mock.calls[0][0];
    expect(key).toMatch(/^pokedex-storage:recovery:/);
    expect(localStorage.getItem(key)).toBe('{');
    store.getState().setTheme('light');
    await store.persist.rehydrate();
    expect(useStorageRecovery.getState()).toBeNull();
    expect(store.getState()).toMatchObject({ team: [], savedTeams: [], theme: 'dark' });
  });

  it('refuses reset on backup failure or a changed baseline', async () => {
    localStorage.setItem('pokedex-storage', '{');
    await store.persist.rehydrate();
    const recovery = useStorageRecovery.getState()!;
    vi.spyOn(localStorage, 'setItem').mockImplementationOnce(() => {});
    expect(await recoverStorage(recovery, 'reset')).toBe(false);
    expect(localStorage.getItem('pokedex-storage')).toBe('{');
    localStorage.setItem('pokedex-storage', collection);
    expect(await recoverStorage(recovery, 'reset')).toBe(false);
    expect(localStorage.getItem('pokedex-storage')).toBe(collection);
  });

  it('keeps edits in memory and rejects explicit writes when Web Locks are unavailable', async () => {
    vi.stubGlobal('navigator', {});
    const tab = store.getState();
    expect(tab.setTeam(list)).toBe(true);
    tab.toggleFavorite(25);
    expect(await tab.saveTeamEntry({ id: 'a', name: 'A', team: list, updatedAt: 1 })).toBe(false);
    expect(
      await tab.restoreBackup({
        team: [],
        favorites: [],
        savedTeams: [],
        theme: 'dark',
        timestamp: '',
      })
    ).toBe(false);
    expect(store.getState()).toMatchObject({
      team: [1, 25],
      favorites: new Set([25]),
      savedTeams: [],
    });
    expect(useStorageUnavailable.getState()).toBe(true);
    expect(localStorage.getItem('pokedex-storage')).toBeNull();
    expect(localStorage.getItem('pokedex_favorites')).toBeNull();
  });

  it.each([50, 51])(
    'preserves all %i hydrated teams and draft without any writes',
    async (length) => {
      const savedTeams = Array.from({ length }, (_, i) => ({
        id: String(i),
        name: `Team ${i}`,
        updatedAt: i,
        team: [{ ...list[0], ...edits }],
      }));
      const raw = JSON.stringify({ version: 1, state: { team: [25], savedTeams } });
      localStorage.setItem('pokedex-storage', raw);
      await store.persist.rehydrate();
      const tab = store.getState();
      expect(tab.savedTeams).toMatchObject(savedTeams);
      const write = vi.spyOn(localStorage, 'setItem');
      const extra = { ...savedTeams[0], id: 'new' };
      expect(await tab.saveTeamEntry(extra)).toBe(false);
      const oversized = [extra, ...savedTeams];
      tab.setSavedTeams(oversized);
      expect(
        await tab.restoreBackup({
          team: [],
          favorites: [],
          savedTeams: oversized,
          theme: 'light',
          timestamp: '',
        })
      ).toBe(false);
      expect(store.getState()).toBe(tab);
      expect(tab.team).toEqual([25]);
      expect(tab.savedTeams).toMatchObject(savedTeams);
      expect(write).not.toHaveBeenCalled();
      expect(localStorage.getItem('pokedex-storage')).toBe(raw);
    }
  );

  it('commits only the first lock holder competing for the last slot', async () => {
    const savedTeams = Array.from({ length: 49 }, (_, i) => ({
      id: String(i),
      name: `Team ${i}`,
      updatedAt: i,
      team: list,
    }));
    const tab = store.getState();
    expect(
      await tab.restoreBackup({
        team: list,
        favorites: [],
        savedTeams,
        theme: 'dark',
        timestamp: '',
      })
    ).toBe(true);
    const queue: (() => void)[] = [];
    vi.stubGlobal('navigator', {
      locks: {
        request: (_key: string, commit: () => boolean) =>
          new Promise<boolean>((resolve) => queue.push(() => resolve(commit()))),
      },
    });
    const write = vi.spyOn(localStorage, 'setItem');
    const winner = { ...savedTeams[0], id: 'winner' };
    const first = tab.saveTeamEntry(winner);
    const second = tab.saveTeamEntry({ ...winner, id: 'loser' });
    expect(write).not.toHaveBeenCalled();
    queue.shift()!();
    expect(write.mock.calls.filter(([key]) => key === 'pokedex-storage')).toHaveLength(1);
    write.mockClear();
    queue.shift()!();
    expect(await Promise.all([first, second])).toEqual([true, false]);
    expect(write).not.toHaveBeenCalled();
    expect(store.getState().savedTeams).toEqual([winner, ...savedTeams]);
    expect(JSON.parse(localStorage.getItem('pokedex-storage')!).state.savedTeams).toEqual([
      winner,
      ...savedTeams,
    ]);
  });

  it('preserves newer synchronous edits across queued saves, restores and implicit writes', async () => {
    const queue: (() => void)[] = [];
    vi.stubGlobal('navigator', {
      locks: {
        request: (_key: string, commit: () => boolean) =>
          new Promise<boolean>((resolve) => queue.push(() => resolve(commit()))),
      },
    });
    const tab = store.getState();
    const save = tab.saveTeamEntry({ id: 'a', name: 'A', team: list, updatedAt: 1 });
    expect(canExit()).toBe(false);
    tab.setTeam(list);
    expect(store.getState().savedTeams).toHaveLength(0);
    expect(store.getState().team).toEqual([1, 25]);
    expect(localStorage.getItem('pokedex-storage')).toBeNull();
    queue.shift()!();
    expect(await save).toBe(true);
    expect(canExit()).toBe(false);
    queue.shift()!();
    await waitFor(() => expect(canExit()).toBe(true));
    const restore = tab.restoreBackup({
      team: [],
      favorites: [],
      savedTeams: [],
      theme: 'dark',
      timestamp: '',
    });
    tab.toggleFavorite(25);
    queue.splice(0).forEach((run) => run());
    expect(await restore).toBe(false);
    await waitFor(() => expect(canExit()).toBe(true));
    expect(JSON.parse(localStorage.getItem('pokedex-storage')!).state).toMatchObject({
      team: [1, 25],
      savedTeams: [{ id: 'a' }],
      favorites: [25],
    });
  });

  it('checks the baseline inside the lock for an implicit favorite edit', async () => {
    const remote = JSON.stringify({ version: 1, state: { team: [4] } });
    const request = vi.fn(async (_key: string, commit: () => boolean) => {
      localStorage.setItem('pokedex-storage', remote);
      return commit();
    });
    vi.stubGlobal('navigator', { locks: { request } });
    store.getState().toggleFavorite(1);
    expect(request).toHaveBeenCalledWith('pokedex-storage', expect.any(Function));
    expect(await request.mock.results[0].value).toBe(false);
    expect(useStorageConflict.getState()).toBe(true);
    expect(localStorage.getItem('pokedex-storage')).toBe(remote);
    expect(localStorage.getItem('pokedex_favorites')).toBeNull();
    expect(canExit()).toBe(false);
    localStorage.removeItem('pokedex-storage');
    vi.unstubAllGlobals();
    store.getState().toggleFavorite(25);
    await waitFor(() => expect(canExit()).toBe(true));
    expect(JSON.parse(localStorage.getItem('pokedex-storage')!).state.favorites).toEqual([1, 25]);
  });

  it('protects edits after a rejected lock until the edit is reverted', async () => {
    const request = vi.fn().mockRejectedValue(new Error('Lock unavailable'));
    vi.stubGlobal('navigator', { locks: { request } });
    store.getState().toggleFavorite(25);
    await waitFor(() => expect(useStorageUnavailable.getState()).toBe(true));
    expect(canExit()).toBe(false);
    store.getState().toggleFavorite(25);
    expect(canExit()).toBe(true);
    expect(request).toHaveBeenCalledOnce();
  });

  it('accepts unchanged edits only for a present member with current storage', () => {
    const tab = store.getState();
    tab.setTeam(list);
    expect(tab.updateTeamMember(25, edits)).toBe(true);
    const saved = store.getState();
    expect(tab.updateTeamMember(25, edits)).toBe(true);
    expect(tab.updateTeamMember(4, edits)).toBe(false);
    expect(store.getState()).toBe(saved);
    const remote = JSON.stringify({ version: 1, state: { team: [4] } });
    localStorage.setItem('pokedex-storage', remote);
    expect(tab.updateTeamMember(25, edits)).toBe(false);
    expect(useStorageConflict.getState()).toBe(true);
    expect(localStorage.getItem('pokedex-storage')).toBe(remote);
    expect(store.getState()).toBe(saved);
  });

  it('does not resurrect a removed shared record even before a storage event', async () => {
    store.setState({ team: [25], teamCustomizations: { 25: edits }, favorites: new Set([25]) });
    expect(localStorage.getItem('pokedex-storage')).toBeTruthy();
    const previousFavorites = localStorage.getItem('pokedex_favorites');
    localStorage.removeItem('pokedex-storage');
    const tab = store.getState();
    tab.setSearchTerm('test');
    tab.setAccent('rose');
    tab.toggleFavorite(1);
    expect(tab.setTeam(list)).toBe(false);
    expect(await tab.saveTeamEntry({ id: 'a', name: 'Stale', team: list, updatedAt: 1 })).toBe(
      false
    );
    expect(useStorageConflict.getState()).toBe(true);
    expect(localStorage.getItem('pokedex-storage')).toBeNull();
    expect(localStorage.getItem('pokedex_favorites')).toBe(previousFavorites);
  });

  it.each([true, false])(
    'preserves a share when storage changes during confirmation (accepted: %s)',
    async (accepted) => {
      store.setState({ team: [1] });
      const encoded = compressTeam([{ ...list[1], ...edits }]);
      history.replaceState(null, '', `/?team_data=${encodeURIComponent(encoded)}&other=x#section`);
      const original = location.href;
      const remote = JSON.stringify({
        version: 1,
        state: { team: [1], teamCustomizations: { 1: { selectedItem: 'Berry' } } },
      });
      vi.mocked(window.confirm).mockImplementationOnce(() => {
        localStorage.setItem('pokedex-storage', remote);
        return accepted;
      });
      const { unmount } = renderHook(usePokemonStoreEffects);
      act(() => store.getState().setMasterPokemonList([list[0]]));
      expect(window.confirm).not.toHaveBeenCalled();
      act(() => store.getState().setMasterPokemonList(list));
      expect(window.confirm).toHaveBeenCalledOnce();
      await waitFor(() => expect(useStorageConflict.getState()).toBe(true));
      expect(location.href).toBe(original);
      expect(store.getState().team).toEqual([1]);
      expect(localStorage.getItem('pokedex-storage')).toBe(remote);
      unmount();
      await store.persist.rehydrate();
      vi.mocked(window.confirm).mockReturnValue(true);
      renderHook(usePokemonStoreEffects);
      expect(window.confirm).toHaveBeenCalledTimes(2);
      await waitFor(() => expect(store.getState().team).toEqual([25]));
      expect(location.search).not.toContain('team_data');
    }
  );

  it('blocks stale writes before a storage event and resumes after rehydration', async () => {
    const saved = { id: 'old', name: 'Old', team: list, updatedAt: 1 };
    store.setState({ team: [1], favorites: new Set([1]), savedTeams: [saved] });
    const remote = JSON.stringify({
      version: 1,
      state: {
        team: [25],
        teamCustomizations: { 25: edits },
        favorites: [25],
        savedTeams: [{ ...saved, id: 'new' }],
      },
    });
    localStorage.setItem('pokedex-storage', remote);
    localStorage.setItem('pokedex_favorites', '[25]');
    const tab = store.getState();
    tab.setSearchTerm('pikachu');
    tab.setTheme('light');
    tab.toggleFavorite(1);
    tab.updateTeamMember(1, { selectedItem: 'Berry' });
    tab.deleteSavedTeam('old');
    expect(await tab.saveTeamEntry({ ...saved, id: 'other' })).toBe(false);
    expect(
      await tab.restoreBackup({
        team: [],
        favorites: [],
        savedTeams: [],
        theme: 'dark',
        timestamp: '',
      })
    ).toBe(false);
    expect(useStorageConflict.getState()).toBe(true);
    expect(store.getState()).toMatchObject({
      searchTerm: 'pikachu',
      favorites: new Set([1]),
      savedTeams: [saved],
      teamCustomizations: {},
    });
    expect(localStorage.getItem('pokedex-storage')).toBe(remote);
    expect(localStorage.getItem('pokedex_favorites')).toBe('[25]');
    await store.persist.rehydrate();
    expect(useStorageConflict.getState()).toBe(false);
    store.getState().toggleFavorite(1);
    expect(JSON.parse(localStorage.getItem('pokedex-storage')!).state).toMatchObject({
      team: [25],
      teamCustomizations: { 25: edits },
      favorites: [25, 1],
      savedTeams: [{ id: 'new' }],
    });
  });

  it.each(['team', 'team_data'])(
    'rejects over-capacity %s without confirmation or URL changes',
    (key) => {
      const members = Array.from({ length: 7 }, (_, i) => ({ ...list[0], id: i + 1 }));
      const value = key === 'team' ? '1,2,3,4,5,6,7' : compressTeam(members);
      store.setState({ team: [25], teamCustomizations: { 25: edits } });
      history.replaceState(null, '', `/?${key}=${encodeURIComponent(value)}&other=x#dex`);
      const original = location.href;
      renderHook(usePokemonStoreEffects);
      act(() => store.getState().setMasterPokemonList([...members, list[1]]));
      expect(window.confirm).not.toHaveBeenCalled();
      expect(store.getState()).toMatchObject({ team: [25], teamCustomizations: { 25: edits } });
      expect(location.href).toBe(original);
    }
  );

  it('restores matching automatic IDs without losing persisted edits or order', async () => {
    store.setState({ team: [25, 1], teamCustomizations: { 25: edits } });
    const saved = localStorage.getItem('pokedex-storage')!;
    store.setState({ team: [], teamCustomizations: {} });
    localStorage.setItem('pokedex-storage', saved);
    await store.persist.rehydrate();
    history.replaceState(null, '', '/?team=25,1');
    renderHook(usePokemonStoreEffects);
    act(() => store.getState().setMasterPokemonList(list));
    expect(window.confirm).not.toHaveBeenCalled();
    expect(store.getState().team).toEqual([25, 1]);
    expect(store.getState().teamCustomizations[25]).toEqual(edits);
  });

  it('consumes an accepted identical customized link without another write', async () => {
    const member = { ...list[1], selectedItem: 'Berry' };
    const encoded = compressTeam([member]);
    store.getState().setTeam(decompressTeam(encoded, list));
    store.getState().setMasterPokemonList(list);
    const write = vi.spyOn(localStorage, 'setItem');
    history.replaceState({ page: 2 }, '', `/?team_data=${encodeURIComponent(encoded)}#dex`);
    vi.mocked(window.confirm).mockReturnValue(true);
    renderHook(usePokemonStoreEffects, { reactStrictMode: true });
    await waitFor(() => expect(location.search).toBe('?team=25'));
    expect(window.confirm).toHaveBeenCalledOnce();
    expect(write).not.toHaveBeenCalled();
    expect(history.state).toEqual({ page: 2 });
    expect(location.hash).toBe('#dex');
  });

  it('retains an accepted share on quota failure until a successful retry', async () => {
    const member = { ...list[1], selectedItem: 'Berry' };
    store.getState().setMasterPokemonList(list);
    history.replaceState(null, '', `/?team_data=${encodeURIComponent(compressTeam([member]))}#dex`);
    const original = location.href;
    const write = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    renderHook(usePokemonStoreEffects, { reactStrictMode: true });
    await waitFor(() => expect(useStorageUnavailable.getState()).toBe(true));
    expect(window.confirm).not.toHaveBeenCalled();
    expect(location.href).toBe(original);
    expect(localStorage.getItem('pokedex-storage')).toBeNull();
    write.mockRestore();
    act(() => store.getState().toggleFavorite(1));
    await waitFor(() => expect(location.search).toBe('?team=25'));
    expect(
      JSON.parse(localStorage.getItem('pokedex-storage')!).state.teamCustomizations[25].selectedItem
    ).toBe('Berry');
  });

  it('hydrates an empty team in URL order when species data is already loaded', () => {
    store.getState().setMasterPokemonList(list);
    history.replaceState(null, '', '/?team=25,1,25');
    renderHook(usePokemonStoreEffects);
    expect(store.getState().team).toEqual([25, 1]);
    expect(window.confirm).not.toHaveBeenCalled();
  });

  it('keeps edits on retained members when accepting a reordered ID link', async () => {
    store.setState({ team: [1, 25], teamCustomizations: { 25: edits } });
    vi.mocked(window.confirm).mockReturnValue(true);
    history.replaceState(null, '', '/?team=25,1');
    renderHook(usePokemonStoreEffects);
    act(() => store.getState().setMasterPokemonList(list));
    await waitFor(() => expect(store.getState().team).toEqual([25, 1]));
    expect(store.getState().teamCustomizations[25]).toMatchObject(edits);
  });

  it.each([
    'team=1',
    `team_data=${encodeURIComponent(compressTeam([{ ...list[1], selectedItem: 'Berry' }]))}`,
  ])('protects edits when declining %s', async (param) => {
    store.setState({ team: [25], teamCustomizations: { 25: edits } });
    history.replaceState({ page: 2 }, '', `/?other=x&${param}#dex`);
    renderHook(usePokemonStoreEffects);
    act(() => store.getState().setMasterPokemonList(list));
    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(store.getState().team).toEqual([25]);
    expect(store.getState().teamCustomizations[25]).toEqual(edits);
    await waitFor(() => expect(location.search).toBe('?other=x&team=25'));
    expect(location.hash).toBe('#dex');
    expect(history.state).toEqual({ page: 2 });
  });

  describe.each([
    ['simple', 'team=1,25'],
    ['compressed', `team_data=${encodeURIComponent(compressTeam(list))}&team=1`],
  ])('%s link on catalog refresh', (_, query) => {
    it.each([true, false])('asks once after refresh (accepted: %s)', async (accepted) => {
      store.setState({ team: [1], teamCustomizations: { 1: edits } });
      history.replaceState(null, '', `/?other=x&${query}#dex`);
      const original = location.href;
      vi.mocked(window.confirm).mockReturnValue(accepted);
      renderHook(usePokemonStoreEffects);
      act(() => store.getState().setMasterPokemonList([list[0]]));
      expect(window.confirm).not.toHaveBeenCalled();
      expect(location.href).toBe(original);
      expect(store.getState().teamCustomizations[1]).toEqual(edits);
      act(() => store.getState().setMasterPokemonList(list));
      act(() => store.getState().setMasterPokemonList([...list]));
      const expected = accepted ? [1, 25] : [1];
      await waitFor(() => expect(location.search).toBe(`?other=x&team=${expected.join('%2C')}`));
      act(() => store.getState().setMasterPokemonList([...list]));
      expect(window.confirm).toHaveBeenCalledOnce();
      expect(store.getState().team).toEqual(expected);
      expect(location.hash).toBe('#dex');
    });

    it('abandons a pending import after a local slot edit', () => {
      store.setState({ team: [1], masterPokemonList: [list[0]] });
      history.replaceState(null, '', `/?${query}`);
      vi.mocked(window.confirm).mockReturnValue(true);
      renderHook(usePokemonStoreEffects);
      act(() => store.getState().updateTeamMember(1, edits));
      act(() => store.getState().setMasterPokemonList(list));
      expect(window.confirm).not.toHaveBeenCalled();
      expect(store.getState().team).toEqual([1]);
      expect(store.getState().teamCustomizations[1]).toMatchObject(edits);
    });
  });

  it('imports a compressed link into an empty roster after a stale initial catalog', () => {
    store.setState({ masterPokemonList: [list[0]] });
    const encoded = compressTeam([{ ...list[1], ...edits }, list[0]]);
    history.replaceState(null, '', `/?team_data=${encodeURIComponent(encoded)}`);
    renderHook(usePokemonStoreEffects);
    expect(store.getState().team).toEqual([]);
    act(() => store.getState().setMasterPokemonList(list));
    expect(store.getState().team).toEqual([25, 1]);
    expect(store.getState().teamCustomizations[25]).toMatchObject(edits);
    expect(window.confirm).not.toHaveBeenCalled();
  });

  it('keeps an incomplete compressed link intact until a reload can resolve every member', async () => {
    store.setState({ team: [25], teamCustomizations: { 25: edits } });
    vi.mocked(window.confirm).mockReturnValue(true);
    const encoded = compressTeam([list[0], list[1]]);
    history.replaceState(null, '', `/?team_data=${encodeURIComponent(encoded)}&team=1#dex`);
    const original = location.href;
    const { unmount } = renderHook(usePokemonStoreEffects);
    act(() => store.getState().setMasterPokemonList([list[0]]));
    expect(window.confirm).not.toHaveBeenCalled();
    expect(store.getState().team).toEqual([25]);
    expect(store.getState().teamCustomizations[25]).toEqual(edits);
    expect(location.href).toBe(original);
    unmount();
    store.getState().setMasterPokemonList(list);
    renderHook(usePokemonStoreEffects, { reactStrictMode: true });
    expect(window.confirm).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(store.getState().team).toEqual([1, 25]));
    expect(location.search).not.toContain('team_data');
  });

  it('imports explicit customizations after consent and consumes the share parameter', async () => {
    store.setState({ team: [1] });
    vi.mocked(window.confirm).mockReturnValue(true);
    const encoded = compressTeam([{ ...list[1], ...edits }, list[0]]);
    history.replaceState(null, '', `/?team_data=${encodeURIComponent(encoded)}`);
    renderHook(usePokemonStoreEffects);
    act(() => store.getState().setMasterPokemonList(list));
    expect(window.confirm).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(store.getState().team).toEqual([25, 1]));
    expect(store.getState().teamCustomizations[25]).toMatchObject(edits);
    expect(new URLSearchParams(location.search).get('team')).toBe('25,1');
    expect(location.search).not.toContain('team_data');
  });

  it('keeps legacy sources recoverable when a sibling is corrupt and writes fail', async () => {
    const legacy = JSON.stringify([{ ...list[1], ...edits }, list[0]]);
    localStorage.setItem('pokedex_team', legacy);
    localStorage.setItem('pokedex_favorites', '{');
    localStorage.setItem(
      'pokedex_saved_teams',
      JSON.stringify([{ id: 'a', name: 'A', team: list, updatedAt: 1 }])
    );
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    await store.persist.rehydrate();
    renderHook(usePokemonStoreEffects);
    act(() => store.getState().setTheme('light'));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(store.getState().team).toEqual([25, 1]);
    expect(store.getState().teamCustomizations[25]).toMatchObject(edits);
    expect(store.getState().savedTeams).toHaveLength(1);
    expect(localStorage.getItem('pokedex_team')).toBe(legacy);
    expect(localStorage.getItem('pokedex_favorites')).toBe('{');
    expect(localStorage.getItem('pokedex_saved_teams')).toBeTruthy();
    expect(localStorage.getItem('pokedex-storage')).toBeNull();
  });
});
