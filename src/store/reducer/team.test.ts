import { describe, it, expect } from 'vitest';
import { reducePokemonStoreTeam } from './team';
import type { Action, PokemonState, TeamSnapshot } from '../pokemonStoreTypes';
import type { PokemonListItem, TeamMember } from '../../types';

const basePokemon = (id: number, name: string): PokemonListItem => ({
  id,
  name,
  imageUrl: '',
  shinyImageUrl: '',
  types: ['normal'],
  flavorText: '',
  stats: [],
  abilities: [],
});

const emptyState = (): PokemonState =>
  ({
    masterPokemonList: [],
    loading: false,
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
    theme: 'dark',
    accent: 'cyan',
    isShiny: false,
    achievements: {},
    gameStats: {},
    savedTeams: [],
  }) as PokemonState;

const ctx = { teamCapacity: 6, maxComparison: 4, maxHistory: 20 };

describe('team history', () => {
  const build = {
    selectedMoves: ['Thunderbolt', 'Surf'],
    selectedAbility: 'Static',
    selectedNature: 'Timid',
    selectedItem: 'Light Ball',
    evs: { speed: 252 },
    ivs: { attack: 0 },
    isShiny: true,
    imageUrl: 'shiny.png',
  };
  const original = {
    team: [25, 6],
    teamCustomizations: { 25: build, 6: { selectedItem: 'Charcoal' } },
  };

  function apply(state: PokemonState, action: Action, maxHistory = ctx.maxHistory) {
    return { ...state, ...reducePokemonStoreTeam(state, action, { ...ctx, maxHistory }) };
  }

  function roster({ team, teamCustomizations }: PokemonState): TeamSnapshot {
    return { team, teamCustomizations };
  }

  it('round trips reorder, removal, overlapping replacement and clear in sequence', () => {
    const replacement = { selectedMoves: ['Volt Switch'], evs: { hp: 252 } };
    const pikachu = { ...basePokemon(25, 'pikachu'), ...replacement };
    const steps: [Action, TeamSnapshot][] = [
      [
        { type: 'REORDER_TEAM', payload: { fromIndex: 0, toIndex: 1 } },
        { ...original, team: [6, 25] },
      ],
      [
        { type: 'REMOVE_FROM_TEAM', payload: 6 },
        { team: [25], teamCustomizations: { 25: build } },
      ],
      [
        { type: 'SET_TEAM', payload: [basePokemon(1, 'bulbasaur'), pikachu] },
        { team: [1, 25], teamCustomizations: { 25: replacement } },
      ],
      [{ type: 'CLEAR_TEAM' }, { team: [], teamCustomizations: {} }],
    ];
    let state: PokemonState = { ...emptyState(), ...original };
    for (const [action, expected] of steps) {
      state = apply(state, action);
      expect(roster(state)).toEqual(expected);
    }
    for (let i = steps.length - 1; i >= 0; i--) {
      state = apply(state, { type: 'UNDO_TEAM' });
      expect(roster(state)).toEqual(i === 0 ? original : steps[i - 1][1]);
    }
    for (const [, expected] of steps) {
      state = apply(state, { type: 'REDO_TEAM' });
      expect(roster(state)).toEqual(expected);
    }
  });

  it('bounds edits, preserves redo through no-ops and discards it on a new edit', () => {
    const edit = (selectedItem: string): Action => ({
      type: 'UPDATE_TEAM_MEMBER',
      payload: { id: 25, updates: { selectedItem } },
    });
    let state: PokemonState = { ...emptyState(), ...original };
    for (const item of ['Berry', 'Magnet', 'Sash']) {
      state = apply(state, edit(item), 2);
    }
    expect(state.history).toHaveLength(2);
    state = apply(apply(state, { type: 'UNDO_TEAM' }, 2), { type: 'UNDO_TEAM' }, 2);
    expect(state.teamCustomizations[25]).toEqual({ ...build, selectedItem: 'Berry' });
    expect(state.history).toHaveLength(0);
    expect(state.future).toHaveLength(2);
    expect(reducePokemonStoreTeam(state, edit('Berry'), ctx)).toBe(state);
    expect(reducePokemonStoreTeam(state, { type: 'REMOVE_FROM_TEAM', payload: 1 }, ctx)).toBe(
      state
    );
    state = apply(state, { type: 'REDO_TEAM' }, 2);
    expect(state.teamCustomizations[25]).toEqual({ ...build, selectedItem: 'Magnet' });
    state = apply(state, edit('Balloon'), 2);
    expect(state.future).toEqual([]);
    expect(apply(state, edit('Berry'), 0).history).toEqual([]);
  });

  it('isolates nested build data from the original input and ignores redundant clears', () => {
    const member = { ...basePokemon(25, 'pikachu'), selectedMoves: ['Surf'], ivs: { attack: 0 } };
    const added = apply(emptyState(), { type: 'ADD_TO_TEAM', payload: member });
    const undone = apply(added, { type: 'UNDO_TEAM' });
    member.selectedMoves.push('Thunderbolt');
    member.ivs.attack = 31;
    expect(reducePokemonStoreTeam(undone, { type: 'CLEAR_TEAM' }, ctx)).toBe(undone);
    expect(roster(apply(undone, { type: 'REDO_TEAM' }))).toEqual({
      team: [25],
      teamCustomizations: { 25: { selectedMoves: ['Surf'], ivs: { attack: 0 } } },
    });
  });
});

describe('reducePokemonStoreTeam customizations', () => {
  it('persists member customizations on UPDATE_TEAM_MEMBER', () => {
    const state: PokemonState = {
      ...emptyState(),
      team: [25],
    };

    const next = reducePokemonStoreTeam(
      state,
      {
        type: 'UPDATE_TEAM_MEMBER',
        payload: {
          id: 25,
          updates: {
            selectedMoves: ['Thunderbolt'],
            selectedNature: 'Timid',
            evs: { speed: 252 },
          },
        },
      },
      ctx
    );

    expect(next).toMatchObject({
      teamCustomizations: {
        25: {
          selectedMoves: ['Thunderbolt'],
          selectedNature: 'Timid',
          evs: { speed: 252 },
        },
      },
    });
  });

  it('captures customizations from SET_TEAM payloads', () => {
    const member: TeamMember = {
      ...basePokemon(6, 'charizard'),
      selectedAbility: 'Solar Power',
      selectedItem: 'Charcoal',
    };

    const next = reducePokemonStoreTeam(emptyState(), { type: 'SET_TEAM', payload: [member] }, ctx);

    expect(next).toMatchObject({
      team: [6],
      teamCustomizations: {
        6: {
          selectedAbility: 'Solar Power',
          selectedItem: 'Charcoal',
        },
      },
    });
  });

  it('prunes customizations when a member is removed', () => {
    const state: PokemonState = {
      ...emptyState(),
      team: [1, 4],
      teamCustomizations: {
        1: { selectedNature: 'Adamant' },
        4: { selectedNature: 'Modest' },
      },
    };

    const next = reducePokemonStoreTeam(state, { type: 'REMOVE_FROM_TEAM', payload: 1 }, ctx);

    expect(next).toMatchObject({
      team: [4],
      teamCustomizations: {
        4: { selectedNature: 'Modest' },
      },
    });
    expect(next && 'teamCustomizations' in next ? next.teamCustomizations?.[1] : undefined).toBe(
      undefined
    );
  });

  it('dedupes species ids when setting a team', () => {
    const memberA: TeamMember = {
      ...basePokemon(25, 'pikachu'),
      selectedNature: 'Timid',
    };
    const memberB: TeamMember = {
      ...basePokemon(25, 'pikachu'),
      selectedNature: 'Jolly',
    };

    const next = reducePokemonStoreTeam(
      emptyState(),
      { type: 'SET_TEAM', payload: [memberA, memberB] },
      ctx
    );

    expect(next).toMatchObject({
      team: [25],
      teamCustomizations: {
        25: { selectedNature: 'Timid' },
      },
    });
  });
});
