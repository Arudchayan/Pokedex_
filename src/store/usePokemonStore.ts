import { useMemo } from 'react';
import { create, createStore } from 'zustand';
import { devtools, persist, type StorageValue } from 'zustand/middleware';
import { useSavedTeamDraft, useShowdownDraft } from './teamDrafts';
import type { PokemonListItem, TeamMember } from '../types';
import {
  ACCENT_COLORS,
  DEFAULT_POKEDEX,
  POKEDEX_OPTIONS,
  UI_CONSTANTS,
  type AccentColor,
  type PokedexId,
} from '../constants';
import type { SortOption } from '../types/sorting';
import { env } from '../config/env';
import { logger } from '../utils/logger';
import type {
  Action,
  PokemonState,
  ReducerContext,
  GameStats,
  SavedTeamEntry,
} from './pokemonStoreTypes';
import { reducePokemonStore } from './pokemonStoreReducer';
import { validateSavedTeam, validateTeamMember } from '../utils/teamStorage';
import { hasSupportedCollections } from '../utils/rosterLimits';
import { regionalForm } from '../utils/regionalForms';
import type { PersistenceRestorePayload } from '../utils/persistenceSchema';
import { sanitizeFavoriteIds, saveFavorites } from '../utils/favorites';
import {
  applyTeamCustomization,
  extractTeamCustomization,
  type TeamMemberCustomization,
} from './teamCustomization';

// Cyberpunk Mode Detection
const CYBERPUNK_ACCENTS: AccentColor[] = [
  'neonPink',
  'neonCyan',
  'neonYellow',
  'neonGreen',
  'neonOrange',
  'neonPurple',
];

export const isCyberpunkAccent = (accent: AccentColor): boolean => {
  return CYBERPUNK_ACCENTS.includes(accent);
};

export type { Action, PokemonState };

// Store Actions Interface
export interface PokemonActions {
  // Data-loading helpers (used by PokemonContext query sync).
  setMasterPokemonList: (list: PokemonListItem[]) => void;
  setLoading: (loading: boolean) => void;
  setRetrying: (isRetrying: boolean) => void;
  setError: (error: string | null) => void;

  // Typed action helpers.
  setSearchTerm: (term: string) => void;
  setGeneration: (generation: string) => void;
  toggleType: (type: string) => void;
  setMinStat: (stat: string, value: number) => void;
  setAbility: (ability: string) => void;
  toggleMonoType: () => void;
  setMinBST: (value: number) => void;
  clearFilters: () => void;
  setFlavorTextSearch: (value: string) => void;

  addToTeam: (pokemon: PokemonListItem) => boolean;
  removeFromTeam: (id: number) => boolean;
  updateTeamMember: (id: number, updates: Partial<TeamMember>) => boolean;
  reorderTeam: (fromIndex: number, toIndex: number) => void;
  clearTeam: () => boolean;
  setTeam: (team: PokemonListItem[]) => boolean;

  setFavorites: (favorites: Set<number>) => void;
  toggleFavorite: (id: number) => void;

  addToComparison: (pokemon: PokemonListItem) => void;
  removeFromComparison: (id: number) => void;
  clearComparison: () => void;
  setComparisonList: (ids: number[]) => void;

  setSort: (sortBy: SortOption, sortOrder: 'asc' | 'desc') => void;
  setPokedex: (pokedex: string) => void;

  toggleTheme: () => void;
  setTheme: (theme: 'dark' | 'light') => void;
  setAccent: (accent: AccentColor) => void;
  toggleShiny: () => void;

  setFilteredPokemon: (list: PokemonListItem[]) => void;
  setIsFiltering: (isFiltering: boolean) => void;
  setReload: (reload: () => Promise<void>) => void;
  reload: () => Promise<void>;
  undo: () => void;
  redo: () => void;

  // Consolidated persistence actions
  unlockAchievement: (id: string) => void;
  recordGameResult: (gameId: string, win: boolean) => void;
  saveTeamEntry: (entry: SavedTeamEntry) => Promise<boolean>;
  deleteSavedTeam: (id: string) => void;
  setSavedTeams: (teams: SavedTeamEntry[]) => void;
  restoreBackup: (backup: PersistenceRestorePayload) => Promise<boolean>;
}

const TEAM_CAPACITY = env.teamCapacity;
const MAX_COMPARISON = env.maxComparison;
const MAX_HISTORY = 20;
const reducerContext: ReducerContext = {
  teamCapacity: TEAM_CAPACITY,
  maxComparison: MAX_COMPARISON,
  maxHistory: MAX_HISTORY,
};

const initialState: PokemonState = {
  masterPokemonList: [],
  loading: true,
  isRetrying: false,
  error: null,
  searchTerm: '',
  selectedGeneration: 'all',
  selectedTypes: [],
  flavorTextSearch: '',
  minStats: {},
  selectedAbility: '',
  isMonoType: false,
  minBST: 0,
  filteredPokemon: [],
  isFiltering: false,
  team: [],
  teamCustomizations: {},
  favorites: new Set(),
  history: [],
  future: [],
  comparisonList: [],
  sortBy: 'id',
  sortOrder: 'asc',
  selectedPokedex: DEFAULT_POKEDEX,
  theme: 'dark',
  accent: 'cyan',
  isShiny: false,

  // Consolidated persistence
  achievements: {},
  gameStats: {},
  savedTeams: [],
};

type PersistedPokemonStorage = {
  team?: number[];
  teamCustomizations?: Record<number, TeamMemberCustomization>;
  favorites?: number[];
  theme?: 'dark' | 'light';
  accent?: AccentColor;
  selectedPokedex?: string;
  achievements?: Record<string, number>;
  gameStats?: Record<string, GameStats>;
  savedTeams?: SavedTeamEntry[];
  // Allow other persisted keys (versioning, middleware metadata, etc).
  [key: string]: unknown;
};

const partializePokemonStore = (state: PokemonState) => ({
  team: state.team,
  teamCustomizations: state.teamCustomizations,
  favorites: Array.from(state.favorites),
  theme: state.theme,
  accent: state.accent,
  selectedPokedex: state.selectedPokedex,
  achievements: state.achievements,
  gameStats: state.gameStats,
  savedTeams: state.savedTeams,
});

type PersistedPokemonState = ReturnType<typeof partializePokemonStore>;
const STORAGE_KEY = 'pokedex-storage';
const STORAGE_VERSION = 1;

function validateSnapshot(raw: string): StorageValue<PersistedPokemonState> {
  const record = JSON.parse(raw);
  const state = record?.state;
  if (
    (record?.version !== 0 && record?.version !== STORAGE_VERSION) ||
    !state ||
    typeof state !== 'object' ||
    Array.isArray(state) ||
    !Object.keys(partializePokemonStore(initialState)).some((key) => Object.hasOwn(state, key)) ||
    ['team', 'favorites', 'savedTeams'].some((key) => key in state && !Array.isArray(state[key]))
  )
    throw new Error('Unsupported Pokédex snapshot');
  if (state.team && normalizeTeam(state.team, []).length !== state.team.length)
    throw new Error('Loading this snapshot would discard a roster member');
  if (
    !(state.team ?? []).every(hasSupportedCollections) ||
    !Object.values(state.teamCustomizations ?? {}).every(hasSupportedCollections)
  )
    throw new Error('Unsupported collections in saved roster');
  if (
    state.favorites &&
    sanitizeFavoriteIds(state.favorites).size !== new Set(state.favorites).size
  )
    throw new Error('Loading this snapshot would discard a favorite');
  // The legacy importer can salvage individual members because its source
  // stays intact. A consolidated record would be replaced on migration/edit.
  for (const entry of state.savedTeams ?? []) {
    const validated = validateSavedTeam(entry);
    if (!validated || validated.team.length !== entry.team.length) {
      throw new Error('Loading this snapshot would discard a saved team or member');
    }
  }
  return record;
}

// Added defaults and property order are harmless. Preserve the source if
// migration or sanitization changes or omits any existing field.
function retainsFields(original: unknown, normalized: unknown): boolean {
  if (original === normalized) return true;
  if (!original || !normalized || typeof original !== 'object' || typeof normalized !== 'object')
    return false;
  if (Array.isArray(original) !== Array.isArray(normalized)) return false;
  return Object.entries(original).every(
    ([key, value]) =>
      Object.hasOwn(normalized, key) &&
      retainsFields(value, (normalized as Record<string, unknown>)[key])
  );
}

function repairTrailingCharacter(raw: string) {
  const candidate = raw.trimEnd().slice(0, -1);
  try {
    validateSnapshot(candidate);
    return candidate;
  } catch {
    return null;
  }
}

type Recovery = { original: string; repaired: string | null };
export const useStorageRecovery = create<Recovery | null>(() => null);

// Track the exact record this tab hydrated or committed. Storage events are
// asynchronous, so check again at write time even when no event has arrived.
let baseline: string | null = null;
let preserveBaseline = false;
let backupKey: string | undefined;
let memoryOnly = false;
let migrating = false;
let lastSnapshot: string | undefined;
let hydration = 0;
let revision = 0;
export const useStorageUnavailable = create<boolean>(() => {
  try {
    return !navigator.locks?.request;
  } catch {
    return true;
  }
});
export const useStorageConflict = create<boolean>(() => false);
export const STORAGE_CONFLICT_MESSAGE =
  'Another tab changed your data. Saving is paused. Reload before editing.';

function hasConflict() {
  const current = localStorage.getItem(STORAGE_KEY);
  const conflict = current !== baseline;
  useStorageConflict.setState(conflict);
  return conflict;
}

export function checkStorageConflict() {
  if (memoryOnly) return false;
  try {
    return hasConflict();
  } catch {
    // Keep in-memory editing available when storage is disabled.
    return useStorageConflict.getState();
  }
}

export function watchStorage() {
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) checkStorageConflict();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener('pageshow', checkStorageConflict);
  checkStorageConflict();
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('pageshow', checkStorageConflict);
  };
}

function serialize(state: PokemonState) {
  return JSON.stringify({ state: partializePokemonStore(state), version: STORAGE_VERSION });
}

const pendingWrites = createStore<number>(() => 0);
// Implicit edits are already visible in memory when the lock request starts.
// Settling that request does not mean the edit reached storage.
let unsavedEdits = false;
export const useExitWarning = create<boolean>(() => false);

function updateExitWarning(dirty = unsavedEdits) {
  unsavedEdits = dirty;
  useExitWarning.setState(dirty || pendingWrites.getState() > 0);
}

function warnBeforeExit(event: BeforeUnloadEvent) {
  event.preventDefault();
  event.returnValue = true;
}

pendingWrites.subscribe(() => updateExitWarning());
useExitWarning.subscribe((warn) => {
  if (warn) window.addEventListener('beforeunload', warnBeforeExit);
  else window.removeEventListener('beforeunload', warnBeforeExit);
});

export function reloadLatestData(localDraft?: 'Showdown' | 'backup') {
  const warnOnExit = useExitWarning.getState();
  const { showdownImportText, importTeamName } = useShowdownDraft.getState();
  const showdown =
    localDraft === 'Showdown' ||
    showdownImportText.length > 0 ||
    importTeamName !== useShowdownDraft.getInitialState().importTeamName;
  const hasDraft =
    showdown || localDraft === 'backup' || useSavedTeamDraft.getState().newTeamName !== '';
  if (warnOnExit || hasDraft) {
    let changes = 'unsaved changes';
    if (hasDraft)
      changes += showdown ? ', including your Showdown draft' : ', including your drafts';
    if (!window.confirm(`Discard ${changes} in this tab and reload the latest saved data?`)) return;
  }
  if (warnOnExit) {
    // Avoid a second prompt, but restore protection if navigation is cancelled.
    window.removeEventListener('beforeunload', warnBeforeExit);
    window.setTimeout(() => {
      if (useExitWarning.getState()) window.addEventListener('beforeunload', warnBeforeExit);
    }, 0);
  }
  window.location.reload();
}

// A queued snapshot may be superseded by another edit. Only consume an incoming
// link once the current state, including any such edit, has reached storage.
export function isSnapshotDurable() {
  return (
    !memoryOnly &&
    !pendingWrites.getState() &&
    lastSnapshot === serialize(usePokemonStore.getState()) &&
    !checkStorageConflict()
  );
}

export function onWritesSettled(listener: () => void) {
  return pendingWrites.subscribe((count) => {
    if (!count) listener();
  });
}

// The check and mutation must run synchronously under the same origin-wide lock.
// Never fall back to an unlocked write, even for migrations and clearStorage().
async function withStorageLock(
  commit: () => boolean,
  recovery: Recovery | null = null
): Promise<boolean> {
  if (memoryOnly || useStorageRecovery.getState() !== recovery) return false;
  const generation = hydration;
  pendingWrites.setState((count) => count + 1);
  try {
    if (!navigator.locks?.request) {
      useStorageUnavailable.setState(true);
      return false;
    }
    return await navigator.locks.request(STORAGE_KEY, () => {
      if (generation !== hydration || useStorageRecovery.getState() !== recovery || hasConflict())
        return false;
      return commit();
    });
  } catch (error) {
    useStorageUnavailable.setState(true);
    logger.warn('Unable to persist Pokédex data', error);
    return false;
  } finally {
    pendingWrites.setState((count) => count - 1);
  }
}

// Called only while holding STORAGE_KEY. Reuse a verified backup on retry
// if the replacement failed (for example, because the quota ran out).
function preserveOriginal() {
  if (baseline === null) return;
  if (!backupKey || localStorage.getItem(backupKey) !== baseline) {
    backupKey = undefined;
    const prefix = `${STORAGE_KEY}:recovery:`;
    // A previous tab or reload may have saved the copy before a quota error.
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(prefix) && localStorage.getItem(key) === baseline) {
        backupKey = key;
        break;
      }
    }
    if (!backupKey) {
      const key = `${prefix}${crypto.randomUUID()}`;
      if (localStorage.getItem(key) !== null) throw new Error('Recovery key already exists');
      localStorage.setItem(key, baseline);
      if (localStorage.getItem(key) !== baseline) throw new Error('Could not verify original data');
      backupKey = key;
    }
  }
  if (hasConflict()) throw new Error('Storage changed during backup');
}

export function recoverStorage(recovery: Recovery, action: 'repair' | 'reset') {
  return withStorageLock(() => {
    const replacement = action === 'repair' ? recovery.repaired : serialize(initialState);
    if (!replacement || recovery.original !== baseline) return false;
    preserveOriginal();
    // Keep writes paused until reload hydrates the replacement.
    localStorage.setItem(STORAGE_KEY, replacement);
    return true;
  }, recovery);
}

function writeSnapshot(value: string) {
  if (preserveBaseline) preserveOriginal();
  localStorage.setItem(STORAGE_KEY, value);
  preserveBaseline = false;
  baseline = lastSnapshot = value;
  updateExitWarning(false);
  useStorageUnavailable.setState(false);
  // Update legacy mirrors only after the authoritative record succeeds.
  try {
    const { favorites, theme, accent } = JSON.parse(value).state;
    saveFavorites(new Set<number>(favorites));
    localStorage.setItem('theme', theme);
    localStorage.setItem('accent', accent);
  } catch {
    // The complete snapshot is already durable.
  }
  return true;
}

const isTheme = (value: unknown): value is 'dark' | 'light' =>
  value === 'dark' || value === 'light';

const isPokedexId = (value: unknown): value is PokedexId =>
  POKEDEX_OPTIONS.some((option) => option.value === value);

function normalizeAccent(value: unknown, fallback: AccentColor): AccentColor {
  if (typeof value === 'string' && ACCENT_COLORS[value as AccentColor]) return value as AccentColor;
  return fallback;
}

function normalizeTeam(value: unknown, fallback: number[]): number[] {
  if (!Array.isArray(value)) return fallback;
  // Handle both legacy (full objects with .id) and new (plain number) formats.
  return value
    .slice(0, TEAM_CAPACITY)
    .map((item: unknown) => {
      if (typeof item === 'number') return item;
      if (
        item &&
        typeof item === 'object' &&
        'id' in item &&
        typeof (item as { id: unknown }).id === 'number'
      ) {
        return (item as { id: number }).id;
      }
      return undefined;
    })
    .filter((id): id is number => id !== undefined && Number.isSafeInteger(id) && id > 0);
}

function normalizeTeamCustomizations(
  value: unknown,
  teamIds: number[],
  fallback: Record<number, TeamMemberCustomization>,
  legacyTeamValue?: unknown
): Record<number, TeamMemberCustomization> {
  const result: Record<number, TeamMemberCustomization> = {};
  const allowed = new Set(teamIds);

  const ingest = (id: number, raw: unknown) => {
    if (!allowed.has(id) || !hasSupportedCollections(raw)) return;
    if (raw && typeof raw === 'object' && 'formId' in raw) {
      const form = regionalForm(id, raw.formId);
      // Validate the edits independently of a corrupt identity. Never trust stored artwork.
      const member = validateTeamMember({
        ...raw,
        id,
        name: form?.[2] ?? 'Unknown form',
        formId: form?.[1],
        imageUrl: '',
      });
      if (!member) return;
      raw = { ...member, formId: form?.[1] ?? 0 };
    }
    const customization = extractTeamCustomization(raw, id);
    if (customization) result[id] = customization;
  };

  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      const id = Number(key);
      if (Number.isFinite(id)) ingest(id, entry);
    }
  }

  // Recover customizations from legacy full-object team arrays.
  if (Object.keys(result).length === 0 && Array.isArray(legacyTeamValue)) {
    for (const item of legacyTeamValue.slice(0, TEAM_CAPACITY)) {
      if (!item || typeof item !== 'object') continue;
      const id = (item as { id?: unknown }).id;
      if (typeof id === 'number') ingest(id, item);
    }
  }

  return Object.keys(result).length > 0 ? result : fallback;
}

function normalizeFavorites(value: unknown, fallback: Set<number>): Set<number> {
  if (value instanceof Set) return sanitizeFavoriteIds(value);
  if (Array.isArray(value)) return sanitizeFavoriteIds(value);
  return fallback;
}

function normalizeAchievements(
  value: unknown,
  fallback: Record<string, number>
): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fallback;
  const result: Record<string, number> = {};
  for (const [key, ts] of Object.entries(value as Record<string, unknown>)) {
    if (typeof ts === 'number' && Number.isFinite(ts)) {
      result[key] = ts;
    }
  }
  return Object.keys(result).length > 0 ? result : fallback;
}

function normalizeGameStats(
  value: unknown,
  fallback: Record<string, GameStats>
): Record<string, GameStats> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fallback;
  const result: Record<string, GameStats> = {};
  for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
    if (v && typeof v === 'object' && 'gameId' in (v as any)) {
      result[key] = v as GameStats;
    }
  }
  return result;
}

function normalizeSavedTeams(value: unknown, fallback: SavedTeamEntry[]): SavedTeamEntry[] {
  if (!Array.isArray(value)) return fallback;
  return value
    .map((entry) => {
      const validated = validateSavedTeam(entry);
      return validated
        ? {
            id: validated.id,
            name: validated.name,
            team: validated.team,
            updatedAt: validated.updatedAt,
          }
        : null;
    })
    .filter((t): t is SavedTeamEntry => t !== null);
}

// Hydration is read-only. Keep the originals for recovery, including malformed
// records, even if the first consolidated write fails or never happens.
function readLegacyValue(key: string, json = true): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw && json ? JSON.parse(raw) : raw;
  } catch (e) {
    logger.warn(`Could not read ${key}`, e);
    return undefined;
  }
}

function readLegacyStorage() {
  return {
    team: readLegacyValue('pokedex_team'),
    favorites: readLegacyValue('pokedex_favorites'),
    theme: readLegacyValue('theme', false),
    accent: readLegacyValue('accent', false),
    achievements: readLegacyValue('pokedex_achievements'),
    gameStats: readLegacyValue('pokedex_game_stats'),
    savedTeams: readLegacyValue('pokedex_saved_teams'),
  };
}

export const usePokemonStore = create<PokemonState & PokemonActions>()(
  devtools(
    persist(
      (set, get) => {
        // Persist explicit saves before publishing them so a failed write never
        // creates a temporary entry or evicts a team from a full collection.
        const commitSave = (changes: Partial<PokemonState>) => {
          writeSnapshot(serialize({ ...get(), ...changes }));
          set(changes);
          return true;
        };

        const dispatchAction = (action: Action) => {
          if (
            (action.type === 'ADD_TO_TEAM' && !hasSupportedCollections(action.payload)) ||
            (action.type === 'UPDATE_TEAM_MEMBER' &&
              !hasSupportedCollections(action.payload.updates)) ||
            (action.type === 'SET_TEAM' && !action.payload.every(hasSupportedCollections)) ||
            (action.type === 'SET_SAVED_TEAMS' &&
              action.payload.some((entry) => !entry.team.every(hasSupportedCollections)))
          )
            return false;
          const current = get();
          const changes = reducePokemonStore(current, action, reducerContext);
          if (
            useStorageRecovery.getState() &&
            (changes.team || changes.savedTeams || changes.favorites || changes.teamCustomizations)
          )
            return false;
          if (changes === current) {
            const unchangedSave =
              action.type === 'SET_TEAM' ||
              (action.type === 'UPDATE_TEAM_MEMBER' && current.team.includes(action.payload.id));
            return unchangedSave && !checkStorageConflict();
          }
          if (
            changes.team ||
            changes.teamCustomizations ||
            changes.favorites ||
            changes.savedTeams
          ) {
            if (checkStorageConflict()) return false;
          }
          set(changes, false, action.type);
          return !useStorageConflict.getState();
        };

        return {
          ...initialState,

          setFilteredPokemon: (list) => set({ filteredPokemon: list }),
          setIsFiltering: (val) => set({ isFiltering: val }),
          setReload: (reload) => set({ reload }),

          // Data-loading helpers.
          setMasterPokemonList: (list) =>
            dispatchAction({ type: 'SET_POKEMON_LIST', payload: list }),
          setLoading: (loading) => dispatchAction({ type: 'SET_LOADING', payload: loading }),
          setRetrying: (isRetrying) =>
            dispatchAction({ type: 'SET_RETRYING', payload: isRetrying }),
          setError: (error) => dispatchAction({ type: 'SET_ERROR', payload: error }),

          // Typed helpers (thin wrappers around dispatchAction).
          setSearchTerm: (term) => dispatchAction({ type: 'SET_SEARCH_TERM', payload: term }),
          setGeneration: (generation) =>
            dispatchAction({ type: 'SET_GENERATION', payload: generation }),
          toggleType: (type) => dispatchAction({ type: 'TOGGLE_TYPE', payload: type }),
          setMinStat: (stat, value) =>
            dispatchAction({ type: 'SET_MIN_STAT', payload: { stat, value } }),
          setAbility: (ability) => dispatchAction({ type: 'SET_ABILITY', payload: ability }),
          toggleMonoType: () => dispatchAction({ type: 'TOGGLE_MONO_TYPE' }),
          setMinBST: (value) => dispatchAction({ type: 'SET_MIN_BST', payload: value }),
          clearFilters: () => dispatchAction({ type: 'CLEAR_FILTERS' }),
          setFlavorTextSearch: (value) =>
            dispatchAction({ type: 'SET_FLAVOR_TEXT_SEARCH', payload: value }),

          addToTeam: (pokemon) => dispatchAction({ type: 'ADD_TO_TEAM', payload: pokemon }),
          removeFromTeam: (id) => dispatchAction({ type: 'REMOVE_FROM_TEAM', payload: id }),
          updateTeamMember: (id, updates) =>
            dispatchAction({ type: 'UPDATE_TEAM_MEMBER', payload: { id, updates } }),
          reorderTeam: (fromIndex, toIndex) =>
            dispatchAction({ type: 'REORDER_TEAM', payload: { fromIndex, toIndex } }),
          clearTeam: () => dispatchAction({ type: 'CLEAR_TEAM' }),
          setTeam: (team) => dispatchAction({ type: 'SET_TEAM', payload: team }),

          setFavorites: (favorites) =>
            dispatchAction({ type: 'SET_FAVORITES', payload: favorites }),
          toggleFavorite: (id) => dispatchAction({ type: 'TOGGLE_FAVORITE', payload: id }),

          addToComparison: (pokemon) =>
            dispatchAction({ type: 'ADD_TO_COMPARISON', payload: pokemon }),
          removeFromComparison: (id) =>
            dispatchAction({ type: 'REMOVE_FROM_COMPARISON', payload: id }),
          clearComparison: () => dispatchAction({ type: 'CLEAR_COMPARISON' }),
          setComparisonList: (ids) => dispatchAction({ type: 'SET_COMPARISON_LIST', payload: ids }),

          setSort: (sortBy, sortOrder) =>
            dispatchAction({ type: 'SET_SORT', payload: { sortBy, sortOrder } }),
          setPokedex: (pokedex) => dispatchAction({ type: 'SET_POKEDEX', payload: pokedex }),

          toggleTheme: () => dispatchAction({ type: 'TOGGLE_THEME' }),
          setTheme: (theme) => dispatchAction({ type: 'SET_THEME', payload: theme }),
          setAccent: (accent) => dispatchAction({ type: 'SET_ACCENT', payload: accent }),
          toggleShiny: () => dispatchAction({ type: 'TOGGLE_SHINY' }),

          // Bound by PokemonProvider (React Query). Default is a safe no-op so callers don't explode in tests.
          reload: async () => {},

          undo: () => dispatchAction({ type: 'UNDO_TEAM' }),
          redo: () => dispatchAction({ type: 'REDO_TEAM' }),

          // Consolidated persistence actions
          unlockAchievement: (id) => dispatchAction({ type: 'UNLOCK_ACHIEVEMENT', payload: id }),
          recordGameResult: (gameId, win) =>
            dispatchAction({ type: 'RECORD_GAME_RESULT', payload: { gameId, win } }),
          saveTeamEntry: (entry) =>
            withStorageLock(() => {
              if (!entry.team.every(hasSupportedCollections)) return false;
              const current = get();
              const changes = reducePokemonStore(
                current,
                { type: 'SAVE_TEAM_ENTRY', payload: entry },
                reducerContext
              );
              return changes !== current && commitSave(changes);
            }),
          deleteSavedTeam: (id) => dispatchAction({ type: 'DELETE_SAVED_TEAM', payload: id }),
          setSavedTeams: (teams) => dispatchAction({ type: 'SET_SAVED_TEAMS', payload: teams }),
          restoreBackup: (backup) => {
            const requested = get();
            return withStorageLock(() => {
              const current = get();
              // Never replace local edits made while waiting for another tab.
              if (
                backup.savedTeams.length > UI_CONSTANTS.MAX_SAVED_TEAMS ||
                !backup.team.every(hasSupportedCollections) ||
                backup.savedTeams.some((entry) => !entry.team.every(hasSupportedCollections)) ||
                current.team !== requested.team ||
                current.teamCustomizations !== requested.teamCustomizations ||
                current.favorites !== requested.favorites ||
                current.savedTeams !== requested.savedTeams ||
                current.theme !== requested.theme
              )
                return false;
              const next = {
                ...current,
                ...reducePokemonStore(
                  current,
                  { type: 'SET_TEAM', payload: backup.team },
                  reducerContext
                ),
                favorites: new Set(backup.favorites),
                savedTeams: backup.savedTeams,
                theme: backup.theme,
                history: [],
                future: [],
              };
              return commitSave(next);
            });
          },
        };
      },
      {
        name: STORAGE_KEY,
        onRehydrateStorage: (before) => {
          const previous = lastSnapshot ?? serialize(before);
          const hadUnsavedEdits = unsavedEdits;
          return (_state, error) => {
            if (_state && !error && hadUnsavedEdits && baseline === null) {
              // Reading an empty slot retained the in-memory roster. Only a
              // successful write can make those edits safe to discard.
              lastSnapshot = previous;
              updateExitWarning(serialize(_state) !== previous);
              return;
            }
            if (error !== undefined || !_state) {
              if (baseline === null) {
                // No original could be read. Allow browsing and local edits,
                // but never treat a failed read as an empty storage slot.
                memoryOnly = true;
                // Compare edits against the pre-read state without claiming durability.
                lastSnapshot = previous;
                updateExitWarning(serialize(before) !== previous);
                useStorageRecovery.setState(null, true);
                useStorageConflict.setState(false);
                useStorageUnavailable.setState(true);
                return;
              }
              memoryOnly = false;
              useStorageRecovery.setState(
                {
                  original: baseline,
                  repaired: repairTrailingCharacter(baseline),
                },
                true
              );
            }
          };
        },
        storage: {
          getItem: (key) => {
            hydration++;
            updateExitWarning(false);
            preserveBaseline = false;
            baseline = null;
            lastSnapshot = undefined;
            baseline = localStorage.getItem(key);
            const record = baseline === null ? null : validateSnapshot(baseline);
            migrating = record?.version === 0;
            useStorageConflict.setState(false);
            return record;
          },
          removeItem: (key) =>
            withStorageLock(() => {
              if (preserveBaseline) preserveOriginal();
              localStorage.removeItem(key);
              preserveBaseline = false;
              baseline = null;
              lastSnapshot = undefined;
              return true;
            }),
          setItem: (_key, record) => {
            const value = JSON.stringify(record);
            // A newer edit, revert or explicit commit supersedes queued snapshots.
            const pending = ++revision;
            if (!useStorageRecovery.getState()) updateExitWarning(value !== lastSnapshot);
            if (value === lastSnapshot) return;
            return withStorageLock(() => pending === revision && writeSnapshot(value));
          },
        },
        // v1: validate `selectedPokedex` so unsupported/legacy values are
        // corrected in storage on the next load instead of being replayed.
        version: STORAGE_VERSION,
        migrate: (persistedState) => {
          const persisted = (persistedState ?? {}) as PersistedPokemonState;
          return {
            ...persisted,
            selectedPokedex: isPokedexId(persisted.selectedPokedex)
              ? persisted.selectedPokedex
              : DEFAULT_POKEDEX,
          };
        },
        partialize: (state: PokemonState & PokemonActions) => partializePokemonStore(state),
        merge: (persistedState: unknown, currentState) => {
          const persisted = (persistedState ?? {}) as PersistedPokemonStorage;
          const hasNewStorage = Boolean(persisted && (persisted.team || persisted.favorites));
          const legacy: Partial<ReturnType<typeof readLegacyStorage>> = hasNewStorage
            ? {}
            : readLegacyStorage();

          const rawTeamSource = hasNewStorage ? persisted.team : legacy.team;
          const team = normalizeTeam(rawTeamSource, currentState.team);
          const teamCustomizations = normalizeTeamCustomizations(
            hasNewStorage ? persisted.teamCustomizations : undefined,
            team,
            Array.isArray(rawTeamSource) ? {} : currentState.teamCustomizations,
            rawTeamSource
          );
          const favorites = normalizeFavorites(
            hasNewStorage ? persisted.favorites : legacy.favorites,
            currentState.favorites
          );
          const themeCandidate = hasNewStorage ? persisted.theme : legacy.theme;
          const theme = isTheme(themeCandidate) ? themeCandidate : currentState.theme;
          const accentCandidate = hasNewStorage ? persisted.accent : legacy.accent;
          const accent = normalizeAccent(accentCandidate, currentState.accent);
          const selectedPokedex = isPokedexId(persisted.selectedPokedex)
            ? persisted.selectedPokedex
            : currentState.selectedPokedex;
          // The Dex control restores regional order through `sortBy`, which is
          // intentionally not persisted. Re-derive it from the persisted Dex so
          // the control and the list keep the user's regional choice on reload.
          const sortBy = selectedPokedex === DEFAULT_POKEDEX ? currentState.sortBy : 'regional-dex';

          // Consolidated persistence fields — prefer persisted Zustand, fall back to legacy
          const achievements = normalizeAchievements(
            persisted.achievements ?? legacy.achievements,
            currentState.achievements
          );
          const gameStats = normalizeGameStats(
            persisted.gameStats ?? legacy.gameStats,
            currentState.gameStats
          );
          const savedTeams = normalizeSavedTeams(
            persisted.savedTeams ?? legacy.savedTeams,
            currentState.savedTeams
          );

          const hydrated: PokemonState & PokemonActions = {
            ...currentState,
            team,
            teamCustomizations,
            favorites,
            theme,
            accent,
            selectedPokedex,
            sortBy,
            achievements,
            gameStats,
            savedTeams,
          };
          // Avoid re-persisting normalized records on a search or data fetch.
          // Zustand still needs to commit an actual version migration.
          lastSnapshot = migrating ? undefined : serialize(hydrated);
          preserveBaseline =
            baseline !== null &&
            !retainsFields(JSON.parse(baseline).state, partializePokemonStore(hydrated));
          if (memoryOnly) {
            memoryOnly = false;
            useStorageUnavailable.setState(!navigator.locks?.request);
          }
          useStorageRecovery.setState(null, true);
          return hydrated;
        },
      }
    )
  )
);

// ---------------------------------------------------------------------------
// Selector hooks: resolve ID arrays → full PokemonListItem objects.
// These are the primary way consumers should read team/comparison data.
// ---------------------------------------------------------------------------

/**
 * Build a presentational placeholder for a persisted team ID whose species
 * details are unavailable (dataset not loaded, provider down, or unknown ID).
 * The ID is preserved so counts, copy/share links and exports stay correct.
 */
export const createUnavailableTeamMember = (id: number): TeamMember => ({
  id,
  name: `Pokémon #${id}`,
  imageUrl: '',
  shinyImageUrl: '',
  types: [],
  flavorText: '',
  stats: [],
  abilities: [],
  detailsUnavailable: true,
});

/**
 * Resolve the persisted team ID array into full TeamMember objects (species +
 * customizations). Membership is authoritative: every stored ID yields an
 * entry, using a labelled placeholder when species details cannot be resolved,
 * so the UI never disagrees with local state.
 */
export const useTeamPokemon = (): TeamMember[] => {
  const teamIds = usePokemonStore((s) => s.team);
  const customizations = usePokemonStore((s) => s.teamCustomizations);
  const masterList = usePokemonStore((s) => s.masterPokemonList);
  return useMemo(() => {
    if (teamIds.length === 0) return [];
    const map = new Map(masterList.map((p) => [p.id, p]));
    return teamIds.map((id) => {
      const customization = customizations[id];
      const base = map.get(id);
      if (!base) {
        return applyTeamCustomization(createUnavailableTeamMember(id), customization);
      }
      return applyTeamCustomization(base, customization);
    });
  }, [teamIds, customizations, masterList]);
};

/** Resolve comparison ID array to full PokemonListItem objects. */
export const useComparisonPokemon = (): PokemonListItem[] => {
  const comparisonIds = usePokemonStore((s) => s.comparisonList);
  const masterList = usePokemonStore((s) => s.masterPokemonList);
  return useMemo(() => {
    if (comparisonIds.length === 0) return [];
    const map = new Map(masterList.map((p) => [p.id, p]));
    return comparisonIds
      .map((id) => map.get(id))
      .filter((p): p is PokemonListItem => p !== undefined);
  }, [comparisonIds, masterList]);
};

/** Resolve an arbitrary ID array to PokemonListItem objects (e.g. for undo preview). */
export const resolveTeamIds = (ids: number[], masterList: PokemonListItem[]): PokemonListItem[] => {
  if (ids.length === 0) return [];
  const map = new Map(masterList.map((p) => [p.id, p]));
  return ids.map((id) => map.get(id)).filter((p): p is PokemonListItem => p !== undefined);
};
