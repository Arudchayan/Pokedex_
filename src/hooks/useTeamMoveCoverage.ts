import { useQueries } from '@tanstack/react-query';
import { pokemonMovesQueryOptions } from '../services/pokemonMovesQuery';
import type { TeamMember } from '../types';
import { moveKey } from '../utils/moveKey';

/** Resolve only the chosen moves, using the same form and cache as the editor. */
export function useTeamMoveCoverage(team: TeamMember[]) {
  const members = team.filter((member) => member.selectedMoves?.some(Boolean));
  const learnsets = useQueries({
    queries: members.map((member) => pokemonMovesQueryOptions(member.formId ?? member.id)),
  });
  const movesByMember = members.map((member, i) => {
    const moves = new Map((learnsets[i].data ?? []).map((move) => [moveKey(move.name), move]));
    return (member.selectedMoves ?? [])
      .filter(Boolean)
      .map((name) => moves.get(moveKey(name)) ?? null);
  });
  const pending = learnsets.some((query) => query.isLoading);
  const unresolved = movesByMember.some((moves) => moves.includes(null));
  const message = pending
    ? 'Loading move coverage…'
    : unresolved
      ? 'Coverage unavailable. Some selected moves could not be resolved.'
      : null;
  return { members, movesByMember, message };
}
