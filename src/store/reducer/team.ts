import type { Action, PokemonState, ReducerContext, TeamSnapshot } from '../pokemonStoreTypes';
import { extractTeamCustomization, mergeTeamCustomization } from '../teamCustomization';

function snapshot({ team, teamCustomizations }: TeamSnapshot): TeamSnapshot {
  return structuredClone({ team, teamCustomizations });
}

export function pushHistory(history: TeamSnapshot[], current: TeamSnapshot, maxHistory: number) {
  if (maxHistory <= 0) return [];
  return [...history, snapshot(current)].slice(-maxHistory);
}

function recordChange(state: PokemonState, ctx: ReducerContext) {
  return { history: pushHistory(state.history, state, ctx.maxHistory), future: [] };
}

function pruneCustomizations(
  customizations: PokemonState['teamCustomizations'],
  teamIds: number[]
): PokemonState['teamCustomizations'] {
  const keep = new Set(teamIds);
  const next: PokemonState['teamCustomizations'] = {};
  for (const [key, value] of Object.entries(customizations)) {
    const id = Number(key);
    if (keep.has(id)) next[id] = value;
  }
  return next;
}

export function reducePokemonStoreTeam(
  state: PokemonState,
  action: Action,
  ctx: ReducerContext
): Partial<PokemonState> | PokemonState | undefined {
  switch (action.type) {
    case 'ADD_TO_TEAM': {
      const id = action.payload.id;
      if (state.team.length >= ctx.teamCapacity || state.team.includes(id)) {
        return state;
      }
      const customization = extractTeamCustomization(action.payload);
      return {
        team: [...state.team, id],
        teamCustomizations: customization
          ? { ...state.teamCustomizations, [id]: customization }
          : state.teamCustomizations,
        ...recordChange(state, ctx),
      };
    }

    case 'REMOVE_FROM_TEAM': {
      const team = state.team.filter((tid) => tid !== action.payload);
      if (team.length === state.team.length) return state;
      return {
        team,
        teamCustomizations: pruneCustomizations(state.teamCustomizations, team),
        ...recordChange(state, ctx),
      };
    }

    case 'UPDATE_TEAM_MEMBER': {
      const { id, updates } = action.payload;
      if (!state.team.includes(id)) return state;
      const existing = state.teamCustomizations[id];
      const next = mergeTeamCustomization(existing, updates);
      if (JSON.stringify(existing ?? {}) === JSON.stringify(next)) return state;
      return {
        teamCustomizations: { ...state.teamCustomizations, [id]: next },
        ...recordChange(state, ctx),
      };
    }

    case 'REORDER_TEAM': {
      const { fromIndex, toIndex } = action.payload;
      if (
        fromIndex < 0 ||
        fromIndex >= state.team.length ||
        toIndex < 0 ||
        toIndex >= state.team.length ||
        fromIndex === toIndex
      ) {
        return state;
      }
      const team = [...state.team];
      const [movedId] = team.splice(fromIndex, 1);
      team.splice(toIndex, 0, movedId);
      return {
        team,
        ...recordChange(state, ctx),
      };
    }

    case 'CLEAR_TEAM':
      if (!state.team.length) return state;
      return {
        team: [],
        teamCustomizations: {},
        ...recordChange(state, ctx),
      };

    case 'SET_TEAM': {
      const limited = action.payload.slice(0, ctx.teamCapacity);
      const seen = new Set<number>();
      const uniqueMembers = limited.filter((member) => {
        if (seen.has(member.id)) return false;
        seen.add(member.id);
        return true;
      });
      const teamIds = uniqueMembers.map((p) => p.id);
      const teamCustomizations: PokemonState['teamCustomizations'] = {};
      for (const member of uniqueMembers) {
        const customization = extractTeamCustomization(member);
        if (customization) teamCustomizations[member.id] = customization;
      }
      const sameIds =
        teamIds.length === state.team.length && teamIds.every((id, i) => id === state.team[i]);
      const sameCustomizations =
        sameIds &&
        Object.keys(teamCustomizations).length === Object.keys(state.teamCustomizations).length &&
        Object.entries(teamCustomizations).every(
          ([id, value]) =>
            JSON.stringify(state.teamCustomizations[Number(id)] ?? null) === JSON.stringify(value)
        );
      if (sameIds && sameCustomizations) {
        return state;
      }
      return {
        team: teamIds,
        teamCustomizations,
        ...recordChange(state, ctx),
      };
    }

    case 'UNDO_TEAM': {
      if (state.history.length === 0) return state;
      const previousTeam = state.history[state.history.length - 1];
      return {
        ...previousTeam,
        history: state.history.slice(0, -1),
        future: [snapshot(state), ...state.future].slice(0, ctx.maxHistory),
      };
    }

    case 'REDO_TEAM': {
      if (state.future.length === 0) return state;
      const nextTeam = state.future[0];
      return {
        ...nextTeam,
        history: pushHistory(state.history, state, ctx.maxHistory),
        future: state.future.slice(1),
      };
    }

    default:
      return undefined;
  }
}
