import React, { useMemo } from 'react';
import { PokemonMove, TeamMember } from '../../types';
import { computeOffensiveCoverage } from '../../utils/teamCoverage';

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
  const summary = useMemo(() => {
    const movesByMember = team.map(
      ({ selectedMoves, allMoves }: TeamMember & { allMoves?: PokemonMove[] }) =>
        (selectedMoves ?? []).map((name) => allMoves?.find((move) => move.name === name) ?? null)
    );
    return computeOffensiveCoverage(team, movesByMember);
  }, [team]);

  const isDark = theme === 'dark';

  return (
    <div className="mt-4 space-y-3">
      <h3 className="text-sm font-bold uppercase tracking-wide opacity-70">
        Offensive Type Coverage
      </h3>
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
    </div>
  );
};

export default TeamCoveragePanel;
