import React, { memo, useId } from 'react';
import { DEFAULT_POKEDEX, POKEDEX_OPTIONS } from '../../constants';
import type { SortOption } from '../../types/sorting';
import { getFocusRingClassName } from '../../utils/focusRing';
import { useMediaQuery } from '../../hooks/useMediaQuery';

export type { SortOption } from '../../types/sorting';

interface SortingControlsProps {
  sortBy: SortOption;
  sortOrder: 'asc' | 'desc';
  onSortChange: (sortBy: SortOption) => void;
  onOrderChange: (order: 'asc' | 'desc') => void;
  theme: 'dark' | 'light';
  selectedPokedex?: string;
  onPokedexChange?: (pokedex: string) => void;
}

const SortingControls: React.FC<SortingControlsProps> = ({
  sortBy,
  sortOrder,
  onSortChange,
  onOrderChange,
  theme,
  selectedPokedex = DEFAULT_POKEDEX,
  onPokedexChange,
}) => {
  const sortOptions: { value: SortOption; label: string }[] = [
    { value: 'id', label: 'Number' },
    { value: 'name', label: 'Name' },
    { value: 'type', label: 'Type' },
    { value: 'favorite', label: sortOrder === 'asc' ? 'Starred first' : 'Starred last' },
  ];

  const statOptions: { value: SortOption; label: string }[] = [
    { value: 'bst', label: 'Base Stat Total' },
    { value: 'hp', label: 'HP' },
    { value: 'attack', label: 'Attack' },
    { value: 'defense', label: 'Defense' },
    { value: 'special-attack', label: 'Sp. Atk' },
    { value: 'special-defense', label: 'Sp. Def' },
    { value: 'speed', label: 'Speed' },
  ];

  const isStatSelected = statOptions.some((opt) => opt.value === sortBy);
  const compact = useMediaQuery('(max-width: 767px)');

  // Multiple instances can be mounted at once, so label/control ids are namespaced.
  const idPrefix = `sorting-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const sortLabelId = `${idPrefix}-sort-label`;
  const dexSelectId = `${idPrefix}-dex-select`;

  const currentDexValue = sortBy === 'regional-dex' ? selectedPokedex : DEFAULT_POKEDEX;
  const focusRingClassName = getFocusRingClassName({ theme });

  return (
    <div className="guide-sorting">
      <div className="guide-sort-fields" role="group" aria-labelledby={sortLabelId}>
        <label
          id={sortLabelId}
          className={`text-xs sm:text-sm font-semibold whitespace-nowrap flex-shrink-0 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}
        >
          Sort by:
        </label>
        <div className="guide-sort-options">
          {!compact &&
            sortOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => onSortChange(option.value)}
                aria-label={
                  option.value === 'id'
                    ? 'Number (Pokedex #)'
                    : option.value === 'favorite'
                      ? `${option.label} (favorites)`
                      : option.label
                }
                aria-pressed={sortBy === option.value}
                className={`px-2.5 py-2 rounded-lg text-xs sm:text-sm sm:px-3 font-semibold whitespace-nowrap transition-all ${focusRingClassName} flex-shrink-0 ${
                  sortBy === option.value
                    ? 'bg-primary-500/30 text-primary-300 border border-primary-400/60 shadow-lg'
                    : theme === 'dark'
                      ? 'bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10 hover:text-white'
                      : 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200 hover:text-slate-900'
                }`}
              >
                {option.label}
              </button>
            ))}

          <div className="relative">
            <select
              value={isStatSelected || compact ? sortBy : ''}
              onChange={(e) => onSortChange(e.target.value as SortOption)}
              aria-label={compact ? 'Sort by' : 'Sort by Stat'}
              className={`appearance-none pl-2.5 pr-7 sm:pl-3 sm:pr-8 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-all ${focusRingClassName} cursor-pointer flex-shrink-0 ${
                isStatSelected
                  ? 'bg-primary-500/30 text-primary-300 border border-primary-400/60 shadow-lg'
                  : theme === 'dark'
                    ? 'bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10 hover:text-white'
                    : 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200 hover:text-slate-900'
              }`}
            >
              {compact ? (
                <optgroup label="Sort by">
                  {sortBy === 'regional-dex' && <option value="regional-dex">Regional #</option>}
                  {sortOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </optgroup>
              ) : (
                <option
                  value=""
                  disabled
                  className={theme === 'dark' ? 'bg-slate-800' : 'bg-white'}
                >
                  Stats
                </option>
              )}
              <optgroup label="Base stats">
                {statOptions.map((option) => (
                  <option
                    key={option.value}
                    value={option.value}
                    className={
                      theme === 'dark' ? 'bg-slate-800 text-slate-300' : 'bg-white text-slate-700'
                    }
                  >
                    {option.label}
                  </option>
                ))}
              </optgroup>
            </select>
            <div
              className={`pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 ${isStatSelected ? 'text-primary-300' : theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M19 9l-7 7-7-7"
                />
              </svg>
            </div>
          </div>
        </div>
      </div>

      <div className="guide-dex flex items-center gap-2">
        <div className="flex items-center gap-2">
          <label
            htmlFor={dexSelectId}
            className={`text-sm font-semibold ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}
          >
            Dex:
          </label>
          <select
            id={dexSelectId}
            value={currentDexValue}
            onChange={(e) => {
              const value = e.target.value;
              if (onPokedexChange) {
                onPokedexChange(value);
              }
              if (value === DEFAULT_POKEDEX) {
                onSortChange('id');
              } else {
                onSortChange('regional-dex');
              }
            }}
            className={`pl-3 pr-8 py-2 rounded-lg text-sm font-semibold transition-all ${focusRingClassName} cursor-pointer ${
              sortBy === 'regional-dex'
                ? 'bg-primary-500/30 text-primary-300 border border-primary-400/60 shadow-lg'
                : theme === 'dark'
                  ? 'bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10 hover:text-white'
                  : 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200 hover:text-slate-900'
            }`}
          >
            {POKEDEX_OPTIONS.map((option) => (
              <option
                key={option.value}
                value={option.value}
                className={
                  theme === 'dark' ? 'bg-slate-800 text-slate-300' : 'bg-white text-slate-700'
                }
              >
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => onOrderChange(sortOrder === 'asc' ? 'desc' : 'asc')}
          className={`p-2 rounded-lg transition-all ${focusRingClassName} ${
            theme === 'dark'
              ? 'bg-white/5 border border-white/10 hover:bg-white/10'
              : 'bg-slate-100 border border-slate-200 hover:bg-slate-200'
          }`}
          title={`Sort ${sortOrder === 'asc' ? 'Descending' : 'Ascending'}`}
          aria-label={`Switch to ${sortOrder === 'asc' ? 'descending' : 'ascending'} sort`}
        >
          {sortOrder === 'asc' ? (
            <svg
              className={`w-5 h-5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M7 11l5-5m0 0l5 5m-5-5v12"
              />
            </svg>
          ) : (
            <svg
              className={`w-5 h-5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M17 13l-5 5m0 0l-5-5m5 5V6"
              />
            </svg>
          )}
        </button>
      </div>
    </div>
  );
};

export default memo(SortingControls);
