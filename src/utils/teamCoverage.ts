import { PokemonMove, TeamMember } from '../types';
import { TYPE_RELATIONS } from '../constants';
import { moveKey } from './moveKey';

// PokéAPI also uses null power for fixed damage, counters and one-hit KOs.
// Include only known variable-power attacks with a super-effective matchup.
const variablePower = new Set([
  'beatup',
  'electroball',
  'fling',
  'grassknot',
  'gyroball',
  'hardpress',
  'heatcrash',
  'heavyslam',
  'lowkick',
  'magnitude',
  'pikapapow',
  'punishment',
  'reversal',
]);

export interface OffensiveCoverageSummary {
  hits: Record<string, number>;
  coverageTypes: string[];
  gaps: string[];
  redundant: string[];
}

export const computeOffensiveCoverage = (
  team: TeamMember[],
  movesByMember: (PokemonMove | null)[][]
): OffensiveCoverageSummary => {
  const hits: Record<string, number> = {};

  for (const type of Object.keys(TYPE_RELATIONS)) {
    hits[type] = 0;
  }

  movesByMember.forEach((memberMoves) => {
    memberMoves.forEach((move) => {
      if (!move?.type || !['physical', 'special'].includes(move.damageClass)) return;
      const key = moveKey(move.name);
      // Ruination and Comeuppance have placeholder power 1; Hard Press has 0.
      if ((move.power ?? 0) <= 1 && !variablePower.has(key)) return;
      const relations = TYPE_RELATIONS[move.type];
      if (!relations) return;
      Object.keys(hits).forEach((defType) => {
        let multiplier = relations[defType] ?? 1;
        if (key === 'freezedry' && defType === 'water') multiplier = 2;
        if (key === 'flyingpress') multiplier *= TYPE_RELATIONS.flying[defType] ?? 1;
        if (multiplier > 1) hits[defType]++;
      });
    });
  });

  const coverageTypes = Object.keys(hits).filter((t) => hits[t] > 0);
  const gaps = Object.keys(hits).filter((t) => hits[t] === 0);
  const redundant = Object.keys(hits).filter((t) => hits[t] > 1);

  return { hits, coverageTypes, gaps, redundant };
};
