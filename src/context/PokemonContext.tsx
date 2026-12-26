import React, { ReactNode, useMemo, useEffect, useCallback, useRef, useLayoutEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { create } from 'zustand';
import { onlineManager, useQuery } from '@tanstack/react-query';
import {
  usePokemonStore,
  useStorageConflict,
  useExitWarning,
  reloadLatestData,
  useStorageUnavailable,
  watchStorage,
  STORAGE_CONFLICT_MESSAGE,
  isCyberpunkAccent,
  PokemonState,
  useTeamPokemon,
  useComparisonPokemon,
} from '../store/usePokemonStore';
import type { Action } from '../store/usePokemonStore';
import { usePokemonStoreEffects } from '../hooks/usePokemonStoreEffects';
import { AccentColor } from '../constants';
import type { PokemonListItem, TeamMember } from '../types';
import { fetchAllPokemons, fetchCatalogSnapshot } from '../services/pokeapiService';
import { CatalogBackup } from './CatalogBackup';

const snapshotKey = ['catalogSnapshot'] as const;

const usePokemonQuerySync = () => {
  const retryingRef = useRef(false);
  const mountedRef = useRef(true);

  // Keep the opt-in copy separate: cached or freshly downloaded live rows always win.
  const backup = useQuery({
    queryKey: snapshotKey,
    queryFn: ({ signal }) => fetchCatalogSnapshot(signal),
    enabled: false,
    networkMode: 'always',
    retry: false,
    gcTime: 0,
  });
  const {
    data: live,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery({
    queryKey: ['pokemonList'],
    networkMode: 'always', // IndexedDB is available even when the browser is offline.
    queryFn: ({ signal, client, queryKey }) => {
      // Tools can retry before the snapshot request triggers another render.
      const snapshot = client.getQueryState(snapshotKey);
      return fetchAllPokemons(
        signal,
        (cached) => {
          if (!client.getQueryData(queryKey)) {
            client.setQueryData(queryKey, cached, { updatedAt: 1 });
          }
        },
        snapshot?.fetchStatus === 'fetching' || snapshot?.data !== undefined
      );
    },
    staleTime: 24 * 60 * 60 * 1000,
    // fetchAllPokemons already performs the bounded 3-attempt cycle with backoff.
    // React Query must not add another retry chain on top of it, and a terminal
    // error must not silently restart via focus/reconnect/remount.
    retry: false,
    retryOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: (query) => !!query.state.data || !!backup.data,
  });
  const data = live ?? backup.data;

  useEffect(() => {
    mountedRef.current = true;
    // A PWA can launch offline without ever receiving an offline event. Seed
    // this state so the first online event triggers a stale catalog refresh.
    if (navigator.onLine === false) onlineManager.setOnline(false);
    usePokemonStore.getState().setRetrying(false);
    return () => {
      mountedRef.current = false;
      retryingRef.current = false;
      usePokemonStore.getState().setRetrying(false);
    };
  }, []);

  useEffect(() => {
    // A manual retry keeps the previous error on screen; only the first load shows skeletons.
    usePokemonStore.getState().setLoading(isLoading && !data && !retryingRef.current);
  }, [isLoading, data]);

  useEffect(() => {
    if (error && !data) {
      usePokemonStore.getState().setError('Failed to fetch Pokemon data.');
    }
  }, [error, data]);

  useEffect(() => {
    if (!data) return;
    const store = usePokemonStore.getState();
    store.setMasterPokemonList(data);
    store.setError(null);
  }, [data]);

  const reload = useCallback(async () => {
    // One bounded cycle at a time, including synchronous double-clicks.
    if (retryingRef.current) return;
    retryingRef.current = true;
    usePokemonStore.getState().setRetrying(true);

    try {
      await refetch({ cancelRefetch: false });
    } catch {
      // The query error state drives the durable error UI; never leak a rejection.
    } finally {
      retryingRef.current = false;
      if (mountedRef.current) {
        usePokemonStore.getState().setRetrying(false);
      }
    }
  }, [refetch]);

  useEffect(() => {
    usePokemonStore.getState().setReload(reload);
  }, [reload]);

  useEffect(watchStorage, []);
  return {
    active: !live && !!backup.data,
    pending: backup.isFetching,
    failed: backup.isError,
    refreshing: isFetching,
    open: () => {
      if (!data && error && !isFetching && !retryingRef.current) {
        void backup.refetch({ cancelRefetch: false });
      }
    },
  };
};

export type { Action };
export { isCyberpunkAccent };

export interface PokemonDispatchContextType {
  reload: () => Promise<void>;
  undo: () => void;
  redo: () => void;
}

export interface PokemonUIContextType {
  theme: 'dark' | 'light';
  accent: AccentColor;
  isShiny: boolean;
  isCyberpunk: boolean;
}

export interface PokemonDataContextType extends Omit<PokemonState, 'theme' | 'accent' | 'isShiny'> {
  /**
   * One entry per persisted team ID. Unresolved IDs are labelled placeholders
   * (`detailsUnavailable`), so membership/counts never depend on species data.
   */
  teamPokemon: TeamMember[];
  /** Resolved comparison objects from masterPokemonList (derived from comparisonList ID array). */
  comparisonPokemon: PokemonListItem[];
  canUndo: boolean;
  canRedo: boolean;
}

export interface PokemonContextType
  extends PokemonDataContextType, PokemonUIContextType, PokemonDispatchContextType {}

// A modal makes the page banner inert. Only suppress it while an inline copy is mounted.
const useInlineBanners = create<number>(() => 0);

export function StorageConflictBanner({
  inline = false,
  localDraft,
}: {
  inline?: boolean;
  localDraft?: 'Showdown' | 'backup';
}) {
  const conflict = useStorageConflict();
  const warnOnExit = useExitWarning();
  useLayoutEffect(() => {
    if (!inline || !conflict) return;
    useInlineBanners.setState((count) => count + 1);
    return () => useInlineBanners.setState((count) => count - 1);
  }, [inline, conflict]);
  if (!conflict) return null;
  return (
    <div
      role="alert"
      className={`${inline ? 'mb-4 rounded-lg' : 'text-center'} bg-slate-900 px-4 py-3 text-sm text-white shadow-lg`}
    >
      {STORAGE_CONFLICT_MESSAGE}{' '}
      {warnOnExit
        ? 'Reloading will discard unsaved changes and drafts in this tab. '
        : 'Reloading will discard any drafts. '}
      Copy any drafts you want to keep.{' '}
      <button
        type="button"
        id={inline ? undefined : 'review-storage-conflict'}
        className="min-h-8 font-bold underline"
        onClick={() => reloadLatestData(localDraft)}
      >
        Reload latest data
      </button>
    </div>
  );
}

export const PokemonProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const backup = usePokemonQuerySync();
  const retryRegional = usePokemonStoreEffects();
  const conflict = useStorageConflict();
  const inlineBanners = useInlineBanners();
  const unavailable = useStorageUnavailable();
  useLayoutEffect(() => {
    if (!conflict) return;
    const url = new URL(window.location.href);
    // Never replay this tab's automatic roster over the other tab's restore.
    const simple = url.searchParams.get('team');
    if (!simple && !url.searchParams.has('team_data')) return;
    if (
      !url.searchParams.has('team_data') &&
      !window.history.state?.pendingTeamConsent &&
      simple === usePokemonStore.getState().team.join(',')
    ) {
      url.searchParams.delete('team');
      window.history.replaceState(window.history.state, '', url);
    } else {
      // Keep an incoming link intact and require fresh consent even if the
      // other tab restored an empty roster. This flag survives a reload.
      window.history.replaceState({ ...window.history.state, pendingTeamConsent: true }, '');
    }
  }, [conflict]);
  return (
    <>
      {conflict && inlineBanners === 0 && <StorageConflictBanner />}
      <CatalogBackup.Provider value={backup}>{children}</CatalogBackup.Provider>
      {unavailable && !conflict && (
        <div
          role="alert"
          className="fixed bottom-4 left-1/2 z-[10000] w-max max-w-[90vw] -translate-x-1/2 rounded-lg bg-slate-900 px-4 py-3 text-sm text-white"
        >
          Browser saving unavailable. Export your data before leaving this tab.
        </div>
      )}
      {retryRegional && (
        <div
          role="alert"
          className="fixed bottom-20 left-1/2 z-50 w-max max-w-[90vw] -translate-x-1/2 rounded-lg bg-slate-900 px-4 py-3 text-sm text-white shadow-lg"
        >
          Regional Dex unavailable. Showing National Dex order.{' '}
          <button type="button" className="font-bold underline" onClick={retryRegional}>
            Retry regional sort
          </button>
        </div>
      )}
    </>
  );
};

export const usePokemonDispatch = (): PokemonDispatchContextType => {
  const reload = usePokemonStore((state) => state.reload);
  const undo = usePokemonStore((state) => state.undo);
  const redo = usePokemonStore((state) => state.redo);

  return useMemo(() => ({ reload, undo, redo }), [reload, undo, redo]);
};

export const usePokemonUI = (): PokemonUIContextType => {
  return usePokemonStore(
    useShallow((state) => ({
      theme: state.theme,
      accent: state.accent,
      isShiny: state.isShiny,
      isCyberpunk: isCyberpunkAccent(state.accent),
    }))
  );
};

export const usePokemonData = (): PokemonDataContextType => {
  const storeSlice = usePokemonStore(
    useShallow((state) => ({
      masterPokemonList: state.masterPokemonList,
      loading: state.loading,
      isRetrying: state.isRetrying,
      error: state.error,
      searchTerm: state.searchTerm,
      selectedGeneration: state.selectedGeneration,
      selectedTypes: state.selectedTypes,
      flavorTextSearch: state.flavorTextSearch,
      minStats: state.minStats,
      selectedAbility: state.selectedAbility,
      isMonoType: state.isMonoType,
      minBST: state.minBST,
      team: state.team,
      teamCustomizations: state.teamCustomizations,
      favorites: state.favorites,
      history: state.history,
      future: state.future,
      comparisonList: state.comparisonList,
      sortBy: state.sortBy,
      sortOrder: state.sortOrder,
      selectedPokedex: state.selectedPokedex,
      filteredPokemon: state.filteredPokemon,
      isFiltering: state.isFiltering,
      canUndo: state.history.length > 0,
      canRedo: state.future.length > 0,
      // Consolidated persistence fields
      achievements: state.achievements,
      gameStats: state.gameStats,
      savedTeams: state.savedTeams,
    }))
  );

  // Resolve ID arrays → full objects for downstream consumers.
  const teamPokemon = useTeamPokemon();
  const comparisonPokemon = useComparisonPokemon();

  return useMemo(
    () => ({ ...storeSlice, teamPokemon, comparisonPokemon }),
    [storeSlice, teamPokemon, comparisonPokemon]
  );
};

export const usePokemon = (): PokemonContextType => {
  const dispatchContext = usePokemonDispatch();
  const uiContext = usePokemonUI();
  const dataContext = usePokemonData();

  return useMemo(
    () => ({
      ...dispatchContext,
      ...uiContext,
      ...dataContext,
    }),
    [dispatchContext, uiContext, dataContext]
  );
};

export { filterPokemonList } from './pokemonStateHelpers';
