import { useEffect, useRef, useState } from 'react';
import {
  checkStorageConflict,
  usePokemonStore,
  isCyberpunkAccent,
  resolveTeamIds,
} from '../store/usePokemonStore';
import { ACCENT_COLORS, AccentColor } from '../constants';
import { env } from '../config/env';
import { fetchRegionalDexMap } from '../services/pokeapiService';
import { applyFilters, applySort } from '../domain/pokemonList';
import { decompressTeam } from '../utils/urlCompression';
import { PokemonListItem } from '../types';
import { MAX_COMPRESSED_LENGTH } from '../utils/securityUtils';

function syncTeamUrl(ids: number[]) {
  const url = new URL(window.location.href);
  if (ids.length) url.searchParams.set('team', ids.join(','));
  else url.searchParams.delete('team');
  url.searchParams.delete('team_data');
  const state = window.history.state?.pendingTeamConsent
    ? { ...window.history.state }
    : window.history.state;
  if (state?.pendingTeamConsent) delete state.pendingTeamConsent;
  window.history.replaceState(state, '', url);
}

export const usePokemonStoreEffects = () => {
  const store = usePokemonStore;
  const workerRef = useRef<Worker | null>(null);
  const requestIdRef = useRef(0);
  const [retryRegional, setRetryRegional] = useState<(() => void) | null>(null);
  const lastSyncedListRef = useRef<PokemonListItem[] | null>(null);
  const lastSyncedFavoritesRef = useRef<Set<number> | null | undefined>(undefined);
  const masterListMapRef = useRef<Map<number, PokemonListItem>>(new Map());
  const supportsWorker = typeof window !== 'undefined' && typeof Worker !== 'undefined';

  // 1. Initial Data Fetch & Worker Setup
  useEffect(() => {
    if (supportsWorker) {
      const worker = new Worker(new URL('../workers/pokemonFilterWorker.ts', import.meta.url), {
        type: 'module',
      });
      workerRef.current = worker;
      lastSyncedListRef.current = null; // Reset cache tracking
      lastSyncedFavoritesRef.current = undefined; // Reset favorites tracking

      worker.onmessage = (event) => {
        if (event.data.requestId !== requestIdRef.current) return;

        // Optimization: Receive IDs and map to objects
        // This drastically reduces data transfer from worker to main thread
        const filteredIds: number[] = event.data.filteredIds;

        if (filteredIds) {
          const filtered = filteredIds
            .map((id) => masterListMapRef.current.get(id))
            .filter((p): p is PokemonListItem => p !== undefined);
          store.getState().setFilteredPokemon(filtered);
        } else if (event.data.filtered) {
          // Fallback (should not be hit with updated worker, but good for safety)
          store.getState().setFilteredPokemon(event.data.filtered);
        }

        store.getState().setIsFiltering(false);
      };

      return () => {
        worker.terminate();
      };
    }
  }, [supportsWorker]);

  // Maintain O(1) Lookup Map for Worker Response reconstruction
  useEffect(() => {
    // Initial population
    const currentList = store.getState().masterPokemonList;
    if (currentList.length > 0 && masterListMapRef.current.size === 0) {
      masterListMapRef.current = new Map(currentList.map((p) => [p.id, p]));
    }

    return store.subscribe((state, prevState) => {
      if (state.masterPokemonList !== prevState.masterPokemonList) {
        masterListMapRef.current = new Map(state.masterPokemonList.map((p) => [p.id, p]));
      }
    });
  }, []);

  // 2. Hydrate Team from URL when Master List Loads
  useEffect(() => {
    let timer: number | undefined;
    const hydrate = () => {
      const { masterPokemonList, team, teamCustomizations, setTeam } = store.getState();
      const params = new URLSearchParams(window.location.search);
      const encoded = params.get('team_data');
      const simple = params.get('team');
      let incoming: PokemonListItem[];
      if (encoded) {
        if (encoded.length > MAX_COMPRESSED_LENGTH) return;
        incoming = decompressTeam(encoded, masterPokemonList);
      } else {
        if (!simple || simple.length > 120 || !/^\d+(,\d+)*$/.test(simple)) return;
        const slots = simple.split(',');
        if (slots.length > env.teamCapacity) return;
        const ids = [...new Set(slots.map(Number))];
        // The automatic URL only records membership. Never replay it over slot edits.
        if (ids.length === team.length && ids.every((id, i) => team[i] === id)) return;
        incoming = resolveTeamIds(ids, masterPokemonList).map((member) => ({
          ...member,
          ...teamCustomizations[member.id],
        }));
        if (incoming.length !== ids.length) return;
      }
      if (!incoming.length || checkStorageConflict()) return;
      const finish = (accepted: boolean) => {
        const latest = store.getState();
        if (latest.team !== team || latest.teamCustomizations !== teamCustomizations) return;
        if (accepted ? !setTeam(incoming) : checkStorageConflict()) return;
        syncTeamUrl(store.getState().team);
      };
      if (!team.length && !window.history.state?.pendingTeamConsent) {
        finish(true);
        return;
      }
      const accepted = window.confirm(
        team.length
          ? 'Replace your current team and its edits with the linked team?'
          : 'Load the linked team into your empty roster?'
      );
      // A native dialog blocks Chromium's storage updates. Recheck on a new
      // task, after the renderer can receive changes queued during the prompt.
      timer = window.setTimeout(() => finish(accepted), 0);
    };
    if (store.getState().masterPokemonList.length) {
      hydrate();
      return () => window.clearTimeout(timer);
    }
    const unsub = store.subscribe((state) => {
      if (!state.masterPokemonList.length) return;
      unsub();
      hydrate();
    });
    return () => {
      unsub();
      window.clearTimeout(timer);
    };
  }, []);

  // 3. Sync Theme/Accent to DOM
  useEffect(() => {
    const updateDOM = (theme: 'dark' | 'light', accent: AccentColor) => {
      try {
        localStorage.setItem('theme', theme);
        localStorage.setItem('accent', accent);
      } catch {
        // Storage can be blocked or full; still apply the preferences in this tab.
      }

      if (theme === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }

      const colors = ACCENT_COLORS[accent];
      if (colors) {
        document.documentElement.style.setProperty('--color-primary-300', colors[300]);
        document.documentElement.style.setProperty('--color-primary-400', colors[400]);
        document.documentElement.style.setProperty('--color-primary-500', colors[500]);
        document.documentElement.style.setProperty('--color-primary-600', colors[600]);
      }

      if (isCyberpunkAccent(accent)) {
        document.documentElement.classList.add('cyberpunk');
      } else {
        document.documentElement.classList.remove('cyberpunk');
      }
    };

    // Initial run
    const { theme, accent } = store.getState();
    updateDOM(theme, accent);

    // Subscribe
    return store.subscribe((state, prevState) => {
      if (state.theme !== prevState.theme || state.accent !== prevState.accent) {
        updateDOM(state.theme, state.accent);
      }
    });
  }, []);

  // 4. Sync Team to URL
  useEffect(() => {
    return store.subscribe((state, prevState) => {
      if (state.team !== prevState.team) {
        syncTeamUrl(state.team);
      }
    });
  }, []);

  // 5. Filtering Logic (Worker or Main Thread)
  useEffect(() => {
    const filterProps = [
      'masterPokemonList',
      'searchTerm',
      'selectedGeneration',
      'selectedTypes',
      'flavorTextSearch',
      'minStats',
      'selectedAbility',
      'isMonoType',
      'minBST',
      'sortBy',
      'sortOrder',
      'favorites',
      'selectedPokedex',
    ] as const;

    // Workers and asynchronous regional sorts share one sequence, including cleanup.
    const nextRequestId = () => ++requestIdRef.current;
    const runFilter = (state: ReturnType<typeof store.getState>) => {
      const requestId = nextRequestId();
      setRetryRegional(null);
      const {
        masterPokemonList,
        sortBy,
        sortOrder,
        favorites,
        searchTerm,
        selectedGeneration,
        selectedTypes,
        flavorTextSearch,
        minStats,
        selectedAbility,
        isMonoType,
        minBST,
        selectedPokedex,
      } = state;

      const filters = {
        searchTerm,
        selectedGeneration,
        selectedTypes,
        flavorTextSearch,
        minStats,
        selectedAbility,
        isMonoType,
        minBST,
      };

      // Optimization: relevantFavorites
      // Use null to represent "not using favorites" for stable caching comparison
      const relevantFavoritesSource = sortBy === 'favorite' ? favorites : null;

      if (supportsWorker && workerRef.current && sortBy !== 'regional-dex') {
        store.getState().setIsFiltering(true);

        // Check if we need to send the list (initial load or update)
        // Only send if reference changed
        const listToSend =
          masterPokemonList !== lastSyncedListRef.current ? masterPokemonList : undefined;

        if (listToSend) {
          lastSyncedListRef.current = listToSend;
        }

        // Check if we need to send favorites
        // Only send if the source Set reference changed (or switched between null/Set)
        let favoritesToSend: number[] | undefined;
        if (relevantFavoritesSource !== lastSyncedFavoritesRef.current) {
          favoritesToSend = relevantFavoritesSource ? Array.from(relevantFavoritesSource) : [];
          lastSyncedFavoritesRef.current = relevantFavoritesSource;
        }

        workerRef.current.postMessage({
          pokemonList: listToSend,
          options: filters,
          sortBy,
          sortOrder,
          favorites: favoritesToSend,
          requestId,
        });
      } else {
        const runMainThreadSort = async () => {
          const relevantFavorites = sortBy === 'favorite' ? favorites : new Set<number>();
          const filtered = applyFilters(masterPokemonList, filters);

          let map: Map<number, number> | undefined;
          if (sortBy === 'regional-dex' && filtered.length) {
            store.getState().setIsFiltering(true);
            try {
              map = await fetchRegionalDexMap(selectedPokedex ?? 'national');
            } catch {
              if (requestId !== requestIdRef.current) return;
              // applySort falls back to national order without a map.
              setRetryRegional(() => () => runFilter(store.getState()));
            }
          }

          if (requestId !== requestIdRef.current) return;
          const sorted = applySort(filtered, sortBy, sortOrder, relevantFavorites, map);
          store.getState().setFilteredPokemon(sorted);
          store.getState().setIsFiltering(false);
        };

        runMainThreadSort();
      }
    };

    // Run once after the subscription is installed. In tests (and occasionally in fast networks),
    // the list can load before the subscribe callback is registered, leaving filteredPokemon empty.
    const initialState = store.getState();
    if (initialState.masterPokemonList.length > 0) {
      runFilter(initialState);
    }

    const unsubscribe = store.subscribe((state, prevState) => {
      const hasChanged = filterProps.some((prop) => state[prop] !== prevState[prop]);

      if (hasChanged) {
        // Skip if only favorites changed but not sorting by favorites
        if (
          state.sortBy !== 'favorite' &&
          state.favorites !== prevState.favorites &&
          filterProps.every((p) => p === 'favorites' || state[p] === prevState[p])
        ) {
          return;
        }

        runFilter(state);
      }
    });
    return () => {
      unsubscribe();
      nextRequestId();
    };
  }, [store, supportsWorker]);
  return retryRegional;
};
