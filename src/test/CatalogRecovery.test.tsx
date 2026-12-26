import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { beforeEach, afterEach, it, expect, vi } from 'vitest';
import { PokemonProvider } from '../context/PokemonContext';
import { CatalogBackup } from '../context/CatalogBackup';
import EncountersTab from '../components/pokemon-detail/EncountersTab';
import { usePokemonStoreEffects } from '../hooks/usePokemonStoreEffects';
import { usePokemonStore as store } from '../store/usePokemonStore';
import {
  fetchAllPokemons,
  fetchCatalogSnapshot,
  fetchEncounterLocations,
  fetchRegionalDexMap,
} from '../services/pokeapiService';

vi.mock('../services/pokeapiService', () => ({
  fetchAllPokemons: vi.fn(),
  fetchCatalogSnapshot: vi.fn(),
  fetchRegionalDexMap: vi.fn(),
  fetchEncounterLocations: vi.fn(),
}));

const list = [1, 2].map((id) => ({
  id,
  name: `mon-${id}`,
  imageUrl: '',
  shinyImageUrl: '',
  flavorText: '',
  stats: [],
  abilities: [],
  types: [],
}));
const reversed = new Map([
  [1, 2],
  [2, 1],
]);
const ids = () => store.getState().filteredPokemon.map((p) => p.id);
const regional = vi.mocked(fetchRegionalDexMap);
const defer = <T,>() => {
  let resolve!: (v: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('Worker', undefined);
  store.setState({
    masterPokemonList: list,
    filteredPokemon: [],
    sortBy: 'regional-dex',
    selectedPokedex: 'kanto',
    sortOrder: 'asc',
    searchTerm: '',
    error: null,
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  onlineManager.setOnline(true);
});

it('ignores a regional response after a newer region has completed', async () => {
  const slow = defer<Map<number, number>>();
  regional.mockReturnValueOnce(slow.promise).mockResolvedValueOnce(reversed);
  renderHook(() => usePokemonStoreEffects());
  await act(async () => {
    store.setState({ selectedPokedex: 'hoenn' });
  });
  expect(ids()).toEqual([2, 1]);
  await act(async () =>
    slow.resolve(
      new Map([
        [1, 1],
        [2, 2],
      ])
    )
  );
  expect(ids()).toEqual([2, 1]);
  expect(store.getState().isFiltering).toBe(false);
});

it('ignores obsolete failures and late completions after cleanup', async () => {
  const first = defer<Map<number, number>>();
  const second = defer<Map<number, number>>();
  regional.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  const { result, unmount } = renderHook(() => usePokemonStoreEffects());
  act(() => store.setState({ selectedPokedex: 'hoenn' }));
  await act(async () => first.reject(new Error('obsolete')));
  expect(result.current).toBeNull();
  expect(store.getState().isFiltering).toBe(true);
  unmount();
  second.resolve(reversed);
  await second.promise;
  expect(ids()).toEqual([]);
});

it('invalidates workers and regional operations in both directions', async () => {
  const slow = defer<Map<number, number>>();
  regional.mockReturnValueOnce(slow.promise);
  const replies: Array<() => void> = [];
  vi.stubGlobal(
    'Worker',
    class {
      onmessage!: (event: unknown) => void;
      postMessage({ requestId }: { requestId: number }) {
        replies.push(() => this.onmessage({ data: { requestId, filteredIds: [1] } }));
      }
      terminate() {}
    }
  );
  store.setState({ sortBy: 'id' });
  renderHook(() => usePokemonStoreEffects());
  act(() => {
    store.setState({ sortBy: 'regional-dex' });
    replies[0]();
  });
  expect(store.getState().isFiltering).toBe(true);
  expect(ids()).toEqual([]);
  act(() => {
    store.setState({ sortBy: 'id' });
    replies[1]();
  });
  await act(async () => slow.resolve(reversed));
  expect(ids()).toEqual([1]);
  expect(store.getState().isFiltering).toBe(false);
});

it('shows national order on regional failure and retries the active sort', async () => {
  vi.mocked(fetchAllPokemons).mockResolvedValue(list);
  regional.mockRejectedValueOnce(new Error('network')).mockResolvedValue(reversed);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PokemonProvider>
        <div />
      </PokemonProvider>
    </QueryClientProvider>
  );
  const retry = await screen.findByRole('button', { name: /retry regional/i });
  expect(ids()).toEqual([1, 2]);
  expect(store.getState().isFiltering).toBe(false);
  fireEvent.click(retry);
  await waitFor(() => expect(ids()).toEqual([2, 1]));
  expect(screen.queryByRole('alert')).toBeNull();
});

it.each(['backup first', 'live first'])(
  'prefers live results when requests overlap: %s',
  async (order) => {
    store.setState({ sortBy: 'id', masterPokemonList: [] });
    const client = new QueryClient();
    const snapshot = defer<typeof list>();
    vi.mocked(fetchCatalogSnapshot).mockReturnValue(snapshot.promise);
    vi.mocked(fetchAllPokemons)
      .mockRejectedValueOnce(new Error('Unavailable'))
      .mockResolvedValue([list[1]]);
    render(
      <QueryClientProvider client={client}>
        <PokemonProvider>
          <CatalogBackup.Consumer>
            {(backup) => <button onClick={backup?.open}>Backup</button>}
          </CatalogBackup.Consumer>
        </PokemonProvider>
      </QueryClientProvider>
    );
    await waitFor(() => expect(store.getState().error).toBeTruthy());
    expect(fetchCatalogSnapshot).not.toHaveBeenCalled();
    expect(vi.mocked(fetchAllPokemons).mock.calls[0][2]).toBe(false);
    fireEvent.click(screen.getByText('Backup'));
    expect(fetchCatalogSnapshot).toHaveBeenCalledOnce();
    if (order === 'backup first') {
      await act(async () => snapshot.resolve(list));
      await waitFor(() => expect(ids()).toEqual([1, 2]));
      expect(client.getQueryData(['pokemonList'])).toBeUndefined();
      expect(store.getState().error).toBeNull();
      await act(async () => {
        onlineManager.setOnline(false);
        onlineManager.setOnline(true);
      });
    } else {
      await act(async () => store.getState().reload());
      await waitFor(() => expect(ids()).toEqual([2]));
      await act(async () => snapshot.resolve(list));
    }
    await waitFor(() => expect(client.isFetching()).toBe(0));
    await waitFor(() => expect(ids()).toEqual([2]));
    expect(store.getState().error).toBeNull();
    expect(fetchAllPokemons).toHaveBeenCalledTimes(2);
    // Other tools can retry the live request before the snapshot has finished downloading.
    // Both orderings must require the complete catalog before publishing or caching it.
    expect(vi.mocked(fetchAllPokemons).mock.calls[1][2]).toBe(true);
  }
);

it.each(['offline event', 'cold offline launch'])(
  'retains a cached catalog and refreshes after %s',
  async (scenario) => {
    if (scenario === 'offline event') onlineManager.setOnline(false);
    else vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    store.setState({ sortBy: 'id', masterPokemonList: [] });
    const refresh = defer<typeof list>();
    vi.mocked(fetchAllPokemons)
      .mockImplementationOnce(async (_, publish) => {
        await Promise.resolve();
        publish?.(list);
        return refresh.promise;
      })
      .mockResolvedValueOnce([list[1]]);
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <PokemonProvider>
          <div />
        </PokemonProvider>
      </QueryClientProvider>
    );
    await waitFor(() => expect(ids()).toEqual([1, 2]));
    await act(async () => refresh.reject(new Error('offline')));
    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(store.getState().error).toBeNull();
    expect(ids()).toEqual([1, 2]);
    vi.restoreAllMocks();
    window.dispatchEvent(new Event('online'));
    await waitFor(() => expect(ids()).toEqual([2]));
    expect(fetchAllPokemons).toHaveBeenCalledTimes(2);
  }
);

it('shows empty encounter copy only after a successful retry', async () => {
  vi.mocked(fetchEncounterLocations)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce([]);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <EncountersTab pokemonId={25} theme="light" />
    </QueryClientProvider>
  );
  const retry = await screen.findByRole('button', { name: 'Retry' });
  expect(screen.queryByText(/no wild encounter/i)).toBeNull();
  fireEvent.click(retry);
  await screen.findByText(/no wild encounter/i);
});
