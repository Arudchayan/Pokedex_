import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useWindowVirtualizer } from '@tanstack/react-virtual';
import { PokemonListItem } from '../../types';
import PokemonGridItem from './PokemonGridItem';
import PokemonListRow from './PokemonListRow';
import PaginationControls from '../layout/PaginationControls';
import { POKEMON_PER_PAGE } from '../../constants';

interface VirtualPokemonListProps {
  pokemonList: PokemonListItem[];
  viewMode: 'grid' | 'list';
  onSelect: (id: number) => void;
  teamIds: Set<number>;
  teamIsFull: boolean;
  favorites: Set<number>;
  comparisonList: number[];
  MAX_COMPARISON: number;
  onAddToTeam: (pokemon: PokemonListItem) => void;
  onRemoveFromTeam: (id: number) => void;
  onToggleFavorite: (id: number) => void;
  onAddToComparison: (pokemon: PokemonListItem) => void;
  theme: string;
  isShiny: boolean;
  isCyberpunk?: boolean;
  isPaginationEnabled?: boolean;
  /** Forces a column count when the list is narrower than the viewport, e.g. beside the filters. */
  gridColumnsOverride?: number;
}

const GRID_ROW_HEIGHT = 274;
const GRID_ROW_HEIGHT_MOBILE = 232;
const LIST_ROW_HEIGHT = 102;

const getGridColumns = (width: number) => {
  if (width >= 1280) return 4;
  if (width >= 1024) return 3;
  if (width >= 640) return 2;
  return 2;
};

const useGridColumns = () => {
  const [columns, setColumns] = useState(() =>
    typeof window === 'undefined' ? 4 : getGridColumns(window.innerWidth)
  );

  useEffect(() => {
    const handleResize = () => setColumns(getGridColumns(window.innerWidth));
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return columns;
};

const VirtualPokemonList: React.FC<VirtualPokemonListProps> = ({
  pokemonList,
  viewMode,
  onSelect,
  teamIds,
  teamIsFull,
  favorites,
  comparisonList,
  MAX_COMPARISON,
  onAddToTeam,
  onRemoveFromTeam,
  onToggleFavorite,
  onAddToComparison,
  theme,
  isShiny,
  isCyberpunk = false,
  isPaginationEnabled = false,
  gridColumnsOverride,
}) => {
  const [requestedPage, setCurrentPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil((pokemonList?.length || 0) / POKEMON_PER_PAGE));
  const currentPage = Math.min(requestedPage, totalPages);
  const detectedGridColumns = useGridColumns();
  const gridColumns = gridColumnsOverride ?? detectedGridColumns;
  const columns = viewMode === 'grid' ? gridColumns : 1;
  const isVirtualized = !isPaginationEnabled;

  const itemsToRender = useMemo(() => {
    if (!isPaginationEnabled || !pokemonList) return pokemonList || [];
    const start = (currentPage - 1) * POKEMON_PER_PAGE;
    return pokemonList.slice(start, start + POKEMON_PER_PAGE);
  }, [pokemonList, currentPage, isPaginationEnabled]);

  useEffect(() => {
    setCurrentPage(currentPage);
  }, [currentPage]);

  const rowCount = Math.ceil(itemsToRender.length / columns);

  const isMobile = typeof window !== 'undefined' && window.innerWidth < 640;
  const virtualizer = useWindowVirtualizer({
    count: isVirtualized ? rowCount : 0,
    estimateSize: () =>
      viewMode === 'grid' ? (isMobile ? GRID_ROW_HEIGHT_MOBILE : GRID_ROW_HEIGHT) : LIST_ROW_HEIGHT,
    overscan: 6,
  });

  const virtualItems = isVirtualized ? virtualizer.getVirtualItems() : [];
  const totalSize = isVirtualized ? virtualizer.getTotalSize() : 0;

  // --- Keyboard navigation ---
  const containerRef = useRef<HTMLDivElement>(null);
  const pendingId = useRef<number | null>(null);
  const focusDetails = useCallback((id: number) => {
    const button = containerRef.current?.querySelector<HTMLButtonElement>(
      `[data-poke-id="${id}"] [data-entry-details]`
    );
    if (!button) return false;
    pendingId.current = null;
    button.focus({ preventScroll: true });
    button.scrollIntoView?.({ block: 'nearest' });
    return true;
  }, []);

  // A distant Home/End target may only mount after the virtualizer scrolls.
  React.useLayoutEffect(() => {
    if (pendingId.current !== null && document.activeElement === containerRef.current)
      focusDetails(pendingId.current);
  });

  /** Arrow / Home / End keyboard navigation */
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        e.defaultPrevented ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        (target !== e.currentTarget && !target.matches('[data-entry-details]'))
      )
        return;
      const total = itemsToRender.length;
      if (total === 0) return;
      const id = Number(target.closest<HTMLElement>('[data-poke-id]')?.dataset.pokeId);
      const focusedIndex = itemsToRender.findIndex((item) => item.id === id);
      let next = focusedIndex;

      switch (e.key) {
        case 'ArrowRight':
          next = focusedIndex < 0 ? 0 : Math.min(focusedIndex + 1, total - 1);
          break;
        case 'ArrowLeft':
          next = focusedIndex < 0 ? 0 : Math.max(focusedIndex - 1, 0);
          break;
        case 'ArrowDown':
          next = focusedIndex < 0 ? 0 : Math.min(focusedIndex + columns, total - 1);
          break;
        case 'ArrowUp':
          next = focusedIndex < 0 ? 0 : Math.max(focusedIndex - columns, 0);
          break;
        case 'Home':
          next = 0;
          break;
        case 'End':
          next = total - 1;
          break;
        default:
          return; // let other keys propagate normally
      }

      e.preventDefault();
      const nextId = itemsToRender[next].id;
      if (!focusDetails(nextId) && isVirtualized) {
        containerRef.current?.focus({ preventScroll: true });
        pendingId.current = nextId;
        virtualizer.scrollToIndex(Math.floor(next / columns), { align: 'auto' });
      }
    },
    [itemsToRender, columns, focusDetails, isVirtualized, virtualizer]
  );

  const renderRow = (
    rowIndex: number,
    virtualRow?: ReturnType<typeof virtualizer.getVirtualItems>[0]
  ) => {
    const start = rowIndex * columns;
    const rowPokemon = itemsToRender.slice(start, start + columns);
    if (rowPokemon.length === 0) return null;
    const gap = viewMode === 'list' ? 12 : isMobile ? 8 : 16;

    return (
      <div
        key={`${viewMode}-${rowIndex}`}
        role="row"
        aria-rowindex={rowIndex + 1}
        data-index={virtualRow?.index}
        ref={virtualRow ? virtualizer.measureElement : undefined}
        style={{
          position: virtualRow ? 'absolute' : 'relative',
          top: virtualRow?.start,
          width: '100%',
          paddingBottom: gap,
          display: 'grid',
          gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
          gap,
        }}
      >
        {rowPokemon.map((pokemon) => {
          const props = {
            pokemon,
            onSelect,
            onAddToTeam,
            onRemoveFromTeam,
            teamIsFull,
            onToggleFavorite,
            onAddToComparison,
            isShiny,
            isCyberpunk,
            theme,
            isInTeam: teamIds.has(pokemon.id),
            isFavorite: favorites.has(pokemon.id),
            isInComparison: comparisonList.includes(pokemon.id),
          };
          return (
            <div key={pokemon.id} role="gridcell" data-poke-id={pokemon.id}>
              {viewMode === 'grid' ? (
                <PokemonGridItem
                  {...props}
                  canAddToComparison={comparisonList.length < MAX_COMPARISON}
                />
              ) : (
                <PokemonListRow
                  {...props}
                  comparisonIsFull={comparisonList.length >= MAX_COMPARISON}
                />
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <>
      <div id="pokemon-list-top" className="scroll-mt-32"></div>
      <div
        ref={containerRef}
        tabIndex={0}
        role="grid"
        aria-label="Pokemon list"
        aria-rowcount={rowCount}
        aria-colcount={columns}
        className="relative w-full"
        style={isVirtualized ? { height: totalSize } : undefined}
        onKeyDown={handleKeyDown}
        onBlurCapture={() => {
          pendingId.current = null;
        }}
      >
        {isVirtualized
          ? virtualItems.map((row) => renderRow(row.index, row))
          : Array.from({ length: rowCount }, (_, index) => renderRow(index))}
      </div>

      {isPaginationEnabled && (
        <PaginationControls
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          theme={theme}
        />
      )}
    </>
  );
};

export default React.memo(VirtualPokemonList);
