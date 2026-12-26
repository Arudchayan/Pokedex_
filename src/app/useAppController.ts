import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { playUISound, toggleAudio, isAudioEnabled } from '../services/soundService';
import { usePokemon } from '../context/PokemonContext';
import { usePokemonStore } from '../store/usePokemonStore';
import { useToast } from '../context/ToastContext';
import { useModalState } from '../hooks/useModalState';
import { useTeamController } from '../hooks/useTeamController';
import { useFilterController } from '../hooks/useFilterController';
import { useComparisonController } from '../hooks/useComparisonController';
import { env } from '../config/env';
import { MAX_POKEMON_ID } from '../constants';

export type ViewMode = 'grid' | 'list';

export const useAppController = () => {
  const {
    loading,
    isRetrying,
    error,
    searchTerm,
    selectedGeneration,
    selectedTypes,
    flavorTextSearch,
    team,
    teamPokemon,
    favorites,
    comparisonList,
    comparisonPokemon,
    sortBy,
    sortOrder,
    theme,
    isShiny,
    masterPokemonList,
    filteredPokemon: matches,
    reload,
    isCyberpunk,
    undo,
    redo,
    canUndo,
    canRedo,
  } = usePokemon();

  const selectedPokedex = usePokemonStore((state) => state.selectedPokedex ?? 'national');
  const setPokedex = usePokemonStore((state) => state.setPokedex);

  const { addToast } = useToast();
  const modalState = useModalState();

  const TEAM_CAPACITY = env.teamCapacity;
  const MAX_COMPARISON = env.maxComparison;

  // Composed controllers
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const filteredPokemon = useMemo(
    () => (favoritesOnly ? matches.filter((entry) => favorites.has(entry.id)) : matches),
    [favoritesOnly, matches, favorites]
  );
  const teamController = useTeamController(filteredPokemon);
  const filterController = useFilterController();
  const clearFilters = filterController.handleClearFilters;
  const handleClearFilters = useCallback(() => {
    setFavoritesOnly(false);
    clearFilters();
  }, [clearFilters]);
  const comparisonController = useComparisonController();

  const [selectedPokemonId, setSelectedPokemonId] = useState<number | null>(null);
  const [keepNationalOrder, setKeepNationalOrder] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(isAudioEnabled());
  const [storedView, setViewMode] = useLocalStorage<ViewMode>('pokedex.catalogView', 'grid');
  const viewMode: ViewMode = storedView === 'list' ? 'list' : 'grid';
  const [isPaginationEnabled, setIsPaginationEnabled] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);

  // For Virtualization, we pass the entire filtered list
  const virtualList = filteredPokemon;

  // Refs for stable callbacks that shouldn't re-bind on filter/list mutations.
  const filteredPokemonRef = useRef(filteredPokemon);
  const favoritesRef = useRef(favorites);

  useEffect(() => {
    filteredPokemonRef.current = filteredPokemon;
  }, [filteredPokemon]);

  useEffect(() => {
    favoritesRef.current = favorites;
  }, [favorites]);

  useBodyScrollLock(selectedPokemonId !== null);

  const handleSelectPokemon = useCallback((id: number) => {
    setKeepNationalOrder(false);
    setSelectedPokemonId(id);
  }, []);

  const handleCloseDetail = useCallback(() => {
    setSelectedPokemonId(null);
  }, []);

  const detailNavigation = useMemo(() => {
    if (selectedPokemonId === null) return {};
    const index = filteredPokemon.findIndex(({ id }) => id === selectedPokemonId);
    const national = keepNationalOrder || index === -1;
    const direction = (step: -1 | 1) => {
      const id = national ? selectedPokemonId + step : filteredPokemon[index + step]?.id;
      if (id == null || id < 1 || id > MAX_POKEMON_ID) return undefined;
      return () => {
        // Crossing a matching species should still let the reverse arrow go back.
        setKeepNationalOrder(national);
        setSelectedPokemonId(id);
      };
    };
    return {
      navigationLabel: national ? 'National Dex' : 'Current results',
      handlePrevious: direction(-1),
      handleNext: direction(1),
    };
  }, [filteredPokemon, keepNationalOrder, selectedPokemonId]);

  const handleToggleFavorite = useCallback(
    (id: number) => {
      const isFav = favoritesRef.current.has(id);
      usePokemonStore.getState().toggleFavorite(id);
      playUISound('click');
      addToast(isFav ? 'Removed from favorites' : 'Added to favorites', 'success');
    },
    [addToast]
  );

  const handleToggleAudio = useCallback(() => {
    const newState = toggleAudio();
    setAudioEnabled(newState);
    playUISound('click');
  }, []);

  const handleToggleShiny = useCallback(() => {
    usePokemonStore.getState().toggleShiny();
  }, []);

  const handlePokedexChange = useCallback(
    (pokedex: string) => {
      setPokedex(pokedex);
    },
    [setPokedex]
  );

  const handleRandomPokemon = useCallback(() => {
    const currentFiltered = filteredPokemonRef.current;
    if (currentFiltered.length > 0) {
      const randomIndex = Math.floor(Math.random() * currentFiltered.length);
      const randomPokemon = currentFiltered[randomIndex];
      handleSelectPokemon(randomPokemon.id);
      playUISound('whoosh');
    }
  }, [handleSelectPokemon]);

  const handleFocusSearch = useCallback(() => {
    const input =
      searchInputRef.current ?? (document.getElementById('main-search') as HTMLInputElement | null);
    input?.focus();
  }, []);

  return {
    // Data + UI
    loading,
    isRetrying,
    error,
    searchTerm,
    selectedGeneration,
    selectedTypes,
    flavorTextSearch,
    team,
    teamPokemon,
    favorites,
    comparisonList,
    comparisonPokemon,
    sortBy,
    sortOrder,
    selectedPokedex,
    theme,
    isShiny,
    isCyberpunk,
    masterPokemonList,
    filteredPokemon,
    virtualList,

    // Derived config
    TEAM_CAPACITY,
    MAX_COMPARISON,

    // Commands
    reload,
    undo,
    redo,
    canUndo,
    canRedo,

    // Local UI state
    audioEnabled,
    viewMode,
    isPaginationEnabled,
    searchInputRef,
    setViewMode,
    setIsPaginationEnabled,

    // Detail view
    selectedPokemonId,
    setSelectedPokemonId,

    // Modal state
    ...modalState,

    // Handlers (local)
    handleSelectPokemon,
    handleCloseDetail,
    ...detailNavigation,
    handleToggleFavorite,
    handleToggleAudio,
    handleToggleShiny,
    handleRandomPokemon,
    handleFocusSearch,
    handlePokedexChange,

    // Composed controllers
    ...teamController,
    ...filterController,
    favoritesOnly,
    setFavoritesOnly,
    handleClearFilters,
    ...comparisonController,
  };
};

export type AppController = ReturnType<typeof useAppController>;
