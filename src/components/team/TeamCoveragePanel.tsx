import React from 'react';
import { useTeamMoveCoverage } from '../../hooks/useTeamMoveCoverage';
import { TeamMember } from '../../types';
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
  const { members, movesByMember, message: status } = useTeamMoveCoverage(team);
  const message = members.length
    ? status
    : 'Choose moves in the team editor to see counts here. The Offensive grid below estimates attacks from each teammate’s types.';
  const summary = message ? null : computeOffensiveCoverage(members, movesByMember);

  const isDark = theme === 'dark';

  return (
    <div className="mt-4 space-y-3">
      <h3 className="text-sm font-bold uppercase tracking-wide text-[var(--team-muted)]">
        Selected move coverage
      </h3>
      {!summary ? (
        <p role="status" className="text-sm">
          {message}
        </p>
      ) : (
        <>
          <p className="text-xs text-[var(--team-muted)]">
            Counts show how many selected moves are super effective against each single type.
            Teammates without moves are excluded here. Variable-power moves count regardless of
            strength. Status and fixed-damage moves are excluded. Abilities, items and field effects
            can change matchups.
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
                  <span className="text-xs font-mono">x{count}</span>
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
