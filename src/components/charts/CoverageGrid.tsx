import { memo, useState } from 'react';
import { TYPE_RELATIONS } from '../../constants';
import { useTeamMoveCoverage } from '../../hooks/useTeamMoveCoverage';
import type { TeamMember } from '../../types';
import { computeOffensiveCoverage } from '../../utils/teamCoverage';
import './coverage-grid.css';

const types = Object.keys(TYPE_RELATIONS);
type Props = { team: TeamMember[]; theme: string; onEdit?: (member: TeamMember) => void };

function defense(member: TeamMember, attack: string) {
  return member.types.reduce((damage, type) => damage * (TYPE_RELATIONS[attack][type] ?? 1), 1);
}

function CoverageGrid({ team, theme, onEdit }: Props) {
  const [offense, setOffense] = useState(false);
  const { members, movesByMember, message } = useTeamMoveCoverage(offense ? team : []);
  if (!team.length) return null;

  const attacks = new Map(
    members.map((member, i) => [
      member,
      computeOffensiveCoverage([member], [movesByMember[i]]).hits,
    ])
  );
  const estimates = offense && members.length < team.length;
  const cells = team.map((member) => {
    if (!offense) return types.map((type) => defense(member, type));
    const hits = attacks.get(member);
    return types.map((type) =>
      Number(hits ? hits[type] > 0 : member.types.some((t) => (TYPE_RELATIONS[t]?.[type] ?? 1) > 1))
    );
  });

  return (
    <section className="coverage-grid" data-theme={theme} aria-label="Coverage Analysis">
      <h3>Coverage Analysis</h3>
      <div role="group" aria-label="Coverage mode">
        <button type="button" aria-pressed={!offense} onClick={() => setOffense(false)}>
          Defensive
        </button>
        <button type="button" aria-pressed={offense} onClick={() => setOffense(true)}>
          Offensive
        </button>
      </div>
      {message ? (
        <p role="status">{message}</p>
      ) : (
        <>
          <ol>
            {team.map((member, index) => (
              <li key={member.id}>
                <b>{index + 1}</b>
                <span>
                  {member.name}
                  {offense && (
                    <small>{attacks.has(member) ? 'Selected moves' : 'Type estimate'}</small>
                  )}
                </span>
                {offense && onEdit && (
                  <button
                    type="button"
                    aria-label={`Edit moves for ${member.name}`}
                    aria-haspopup="dialog"
                    onClick={() => onEdit(member)}
                  >
                    Edit moves
                  </button>
                )}
              </li>
            ))}
          </ol>
          {offense ? (
            <p>
              ✓ means a super-effective attack against the listed single type. Totals count
              teammates.
              {estimates &&
                ' A type estimate assumes attacks matching the Pokémon’s own types when no moves are selected.'}
            </p>
          ) : (
            <p>
              Damage received by type. W counts weaknesses. R counts resistances and immunities.
              Abilities and items can change these values.
            </p>
          )}
          <table>
            <caption>{offense ? 'Team Coverage' : 'Team Weakness'}</caption>
            <thead>
              <tr>
                <th scope="col">Type</th>
                {team.map((member, index) => (
                  <th
                    key={member.id}
                    scope="col"
                    aria-label={`${index + 1}. ${member.name}`}
                    title={member.name}
                  >
                    {index + 1}
                  </th>
                ))}
                {offense ? (
                  <th scope="col" aria-label="Total teammates with coverage">
                    Total
                  </th>
                ) : (
                  <>
                    <th scope="col" aria-label="Weak">
                      W
                    </th>
                    <th scope="col" aria-label="Resistant or immune">
                      R
                    </th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {types.map((type, index) => {
                const values = cells.map((row) => row[index]);
                const weak = values.filter((value) => value > 1).length;
                const resist = values.filter((value) => value < 1).length;
                return (
                  <tr key={type}>
                    <th scope="row">{type}</th>
                    {values.map((value, i) => {
                      const strong = offense ? value === 1 : value < 1;
                      const label = offense
                        ? value
                          ? 'Super effective'
                          : 'No super-effective attack'
                        : `${value}× damage`;
                      return (
                        <td
                          key={team[i].id}
                          data-result={strong ? 'strong' : value > 1 ? 'weak' : undefined}
                          aria-label={label}
                          title={label}
                        >
                          {offense
                            ? value
                              ? '✓'
                              : '–'
                            : value === 0.25
                              ? '¼'
                              : value === 0.5
                                ? '½'
                                : value}
                        </td>
                      );
                    })}
                    {offense ? (
                      <td>{values.filter(Boolean).length}</td>
                    ) : (
                      <>
                        <td data-result={weak ? 'weak' : undefined}>{weak}</td>
                        <td data-result={resist ? 'strong' : undefined}>{resist}</td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}

export default memo(CoverageGrid);
