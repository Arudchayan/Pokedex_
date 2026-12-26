import React from 'react';
import { useQueries } from '@tanstack/react-query';
import { TeamMember } from '../../types';
import { pokemonMovesQueryOptions } from '../../services/pokemonMovesQuery';
import { computeOffensiveCoverage } from '../../utils/teamCoverage';
import { moveKey } from './learnset';

interface TeamCoveragePanelProps {
  team: TeamMember[];
  theme: 'dark' | 'light';
}

const ALL_TYPES = [
  'normal',
  'fire',
  'water',
  'electric',
  'grass',
  'ice',
  'fighting',
  'poison',
  'ground',
  'flying',
  'psychic',
  'bug',
  'rock',
  'ghost',
  'dragon',
  'dark',
  'steel',
  'fairy',
];

export const TeamCoveragePanel: React.FC<TeamCoveragePanelProps> = ({ team, theme }) => {
  const members = team.filter((member) => member.selectedMoves?.some(Boolean));
  const learnsets = useQueries({
    queries: members.map((member) => pokemonMovesQueryOptions(member.formId ?? member.id)),
  });
  const movesByMember = members.map((member, i) => {
    const rows = learnsets[i].data ?? [];
    const moves = new Map(rows.map((move) => [moveKey(move.name), move]));
    return (member.selectedMoves ?? [])
      .filter(Boolean)
      .map((name) => moves.get(moveKey(name)) ?? null);
  });
  const message = !members.length
    ? 'Choose moves to see offensive coverage.'
    : learnsets.some((query) => query.isPending)
      ? 'Loading move coverage…'
      : movesByMember.some((moves) => moves.includes(null))
        ? 'Coverage unavailable. Some selected moves could not be resolved.'
        : null;
  const summary = message ? null : computeOffensiveCoverage(members, movesByMember);

  const isDark = theme === 'dark';

  return (
    <div className="mt-4 space-y-3">
      <h3 className="text-sm font-bold uppercase tracking-wide opacity-70">
        Offensive Type Coverage
      </h3>
      {!summary ? (
        <p role="status" className="text-sm">
          {message}
        </p>
      ) : (
        <>
          <p className="text-xs text-[var(--team-muted)]">
            Counts estimate how many selected moves are super effective against each single type.
            Variable-power moves count regardless of strength. Status and fixed-damage moves are
            excluded. Abilities, items and field effects can change matchups.
          </p>
          <div
            className={`grid grid-cols-3 gap-1 rounded-xl p-2 text-xs ${
              isDark ? 'bg-black/30' : 'bg-slate-50'
            }`}
          >
            {ALL_TYPES.map((type) => {
              const count = summary.hits[type] ?? 0;
              const intensity = count
                ? 'font-bold text-[var(--team-accent)]'
                : 'text-[var(--team-muted)]';

              return (
                <div
                  key={type}
                  className={`flex flex-wrap items-center justify-center gap-1 py-1 ${intensity}`}
                >
                  <span className="capitalize leading-tight">{type}</span>
                  <span className="text-[10px] font-mono opacity-80">x{count}</span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};

export default TeamCoveragePanel;
