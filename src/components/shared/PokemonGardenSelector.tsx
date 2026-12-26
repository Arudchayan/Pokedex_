import React, { useState, useMemo } from 'react';
import { resolveEntryForSpecies, spriteUrlFor } from '../../pets/walkersPack';
import { MAX_CHOSEN_SPECIES } from '../../pets/walkersSettings';
import Input from '../base/Input';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import { useReducedData } from '../../hooks/useReducedData';
import { useSpriteStore } from '../../store/useSpriteStore';

interface PokemonGardenSelectorProps {
  value: string[];
  onChange: (value: string[]) => void;
  options: string[];
  placeholder?: string;
}

const PokemonGardenSelector: React.FC<PokemonGardenSelectorProps> = ({
  value,
  onChange,
  options,
  placeholder = 'Search Pokemon...',
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const reducedMotion = usePrefersReducedMotion();
  const reducedData = useReducedData();
  const animated = useSpriteStore((s) => s.animated);
  const showPreviews = animated && !reducedMotion && !reducedData;

  // Filter options based on search term
  const filteredOptions = useMemo(() => {
    return options.filter((option) => option.toLowerCase().includes(searchTerm.toLowerCase()));
  }, [options, searchTerm]);

  const chosen = new Set(value);
  const remaining = Math.max(0, MAX_CHOSEN_SPECIES - value.length);
  const candidates = filteredOptions.filter((name) => !chosen.has(name));
  const additions = candidates.slice(0, remaining);

  const toggleSelection = (pokemon: string) => {
    if (chosen.has(pokemon)) {
      onChange(value.filter((v) => v !== pokemon));
    } else if (remaining) {
      onChange([...value, pokemon]);
    }
  };

  const clearAll = () => {
    onChange([]);
  };

  const addMatches = () => {
    onChange([...value, ...additions]);
  };

  // Base URL for sprites (using the same as walkers)
  const baseUrl = 'https://raw.githubusercontent.com/Arudchayan/vscode-pokemon/main';

  return (
    <div className="grid gap-4">
      {/* Search Input */}
      <Input
        type="text"
        aria-label="Search walker species"
        className="bg-slate-800"
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        placeholder={placeholder}
        clearable
        onClear={() => setSearchTerm('')}
        prefix={
          <svg
            className="w-4 h-4"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
        }
      />

      {/* Quick Actions */}
      <p role="status" className="text-sm text-[var(--guide-ink)]">
        {value.length} of {MAX_CHOSEN_SPECIES} selected.{' '}
        {remaining === 0
          ? 'Remove a species to add another.'
          : 'Walkers appear in selection order, up to your walker count.'}
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={addMatches}
          disabled={additions.length === 0}
          className="flex-1 rounded-lg border border-[var(--guide-line)] bg-[var(--guide-soft)] px-3 py-2 text-sm font-medium hover:bg-[var(--guide-active)] disabled:opacity-50 disabled:cursor-not-allowed transition"
        >
          {additions.length === 0
            ? 'Add matches'
            : additions.length < candidates.length
              ? `Add first ${additions.length === 1 ? 'match' : additions.length}`
              : `Add ${additions.length} ${additions.length === 1 ? 'match' : 'matches'}`}
        </button>
        <button
          type="button"
          onClick={clearAll}
          disabled={value.length === 0}
          className="flex-1 rounded-lg border border-[var(--guide-line)] bg-[var(--guide-soft)] px-3 py-2 text-sm font-medium hover:bg-[var(--guide-active)] disabled:opacity-50 disabled:cursor-not-allowed transition"
        >
          Clear All {value.length > 0 && `(${value.length})`}
        </button>
      </div>

      {/* Pokemon Garden Grid */}
      <div
        className="rounded-lg border border-white/10 bg-gradient-to-br from-slate-800/95 to-slate-900/95 backdrop-blur-sm p-4 overflow-y-auto"
        style={{ maxHeight: '500px' }}
      >
        {filteredOptions.length === 0 ? (
          <div className="py-12 text-center text-slate-400">
            <svg
              className="w-16 h-16 mx-auto mb-4 opacity-50"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
            <p className="font-medium">No Pokemon found</p>
            <p className="text-sm mt-1">Try a different search term</p>
          </div>
        ) : !showPreviews ? (
          <div className="flex flex-wrap gap-2">
            {filteredOptions.map((pokemon) => {
              const selected = chosen.has(pokemon);
              return (
                <button
                  key={pokemon}
                  type="button"
                  aria-label={pokemon}
                  aria-pressed={selected}
                  disabled={!selected && !remaining}
                  onClick={() => toggleSelection(pokemon)}
                  className="min-h-11 max-w-full break-words rounded-lg border border-slate-500 px-3 text-sm capitalize text-white aria-pressed:border-emerald-300 aria-pressed:bg-emerald-900 disabled:opacity-60"
                >
                  {selected && <span aria-hidden="true">✓ </span>}
                  {pokemon}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3">
            {filteredOptions.map((pokemon) => {
              const isSelected = chosen.has(pokemon);
              const entry = resolveEntryForSpecies(pokemon);
              const spriteUrl = entry ? spriteUrlFor(baseUrl, entry, 'walk') : '';

              return (
                <button
                  key={pokemon}
                  type="button"
                  aria-label={pokemon}
                  aria-pressed={isSelected}
                  disabled={!isSelected && !remaining}
                  onClick={() => toggleSelection(pokemon)}
                  className={`group relative aspect-square rounded-xl border-2 transition-all duration-300 overflow-hidden disabled:opacity-60 ${
                    isSelected
                      ? 'border-emerald-400 bg-emerald-500/20 shadow-lg shadow-emerald-500/30 scale-105'
                      : 'border-white/10 bg-black/20 hover:border-white/30 hover:bg-white/5 hover:scale-105'
                  }`}
                  title={pokemon}
                >
                  {/* Pokemon Sprite */}
                  <div className="w-full h-full flex items-center justify-center p-2">
                    {entry ? (
                      <img
                        src={spriteUrl}
                        alt={pokemon}
                        className="w-full h-full object-contain pixelated"
                        loading="lazy"
                        style={{ imageRendering: 'pixelated' }}
                      />
                    ) : (
                      <span className="truncate text-xs text-white">{pokemon}</span>
                    )}
                  </div>

                  {/* Selection Checkmark */}
                  {isSelected && (
                    <div className="absolute top-1 right-1 w-6 h-6 rounded-full bg-emerald-500 border-2 border-white flex items-center justify-center shadow-lg animate-in zoom-in-50 duration-200">
                      <svg
                        className="w-4 h-4 text-white"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={3}
                          d="M5 13l4 4L19 7"
                        />
                      </svg>
                    </div>
                  )}

                  {/* Pokemon Name Tooltip on Hover */}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 p-2">
                    <p className="text-xs font-bold text-white capitalize text-center truncate">
                      {pokemon}
                    </p>
                  </div>

                  {/* Glow effect on selected */}
                  {isSelected && (
                    <div className="absolute inset-0 bg-emerald-400/10 pointer-events-none" />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {searchTerm && (
        <p className="text-xs text-[var(--guide-muted)]">
          Showing {filteredOptions.length} of {options.length}
        </p>
      )}
    </div>
  );
};

export default PokemonGardenSelector;
