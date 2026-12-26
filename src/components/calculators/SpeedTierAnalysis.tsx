import React, { useMemo, memo } from 'react';
import { TeamMember } from '../../types';
import { calculateStat } from '../../utils/damageFormula';
import { matchNature } from '../../utils/nature';
import { abilityKey } from '../../utils/teamAbility';

// Training items still reduce Speed when Klutz suppresses other held items.
const trainingItems = new Set([
  'machobrace',
  'poweranklet',
  'powerband',
  'powerbelt',
  'powerbracer',
  'powerlens',
  'powerweight',
]);

interface SpeedTierAnalysisProps {
  team: TeamMember[];
  theme: 'dark' | 'light';
}

interface SpeedTierItem {
  id: string;
  name: string;
  speed: number;
  isBenchmark: boolean;
  imageUrl?: string;
  description?: string;
}

// Benchmarks at Level 100 (Max Speed = 31 IV, 252 EV, +Speed Nature)
const BENCHMARKS = [
  { name: 'Regieleki (Max)', speed: 548 },
  { name: 'Scarf Garchomp', speed: 499, description: 'Base 102, Choice Scarf' },
  { name: 'Dragapult (Max)', speed: 421 },
  { name: 'Iron Bundle (Max)', speed: 408 },
  { name: 'Flutter Mane (Max)', speed: 405 },
  { name: 'Meowscarada (Max)', speed: 379 },
  { name: 'Roaring Moon (Max)', speed: 370 },
  { name: 'Iron Valiant (Max)', speed: 364 },
  { name: 'Garchomp (Max)', speed: 333 },
  { name: 'Palafin (Max)', speed: 328 },
  { name: 'Urshifu (Max)', speed: 322 },
  { name: 'Landorus-T (Max)', speed: 309 },
  { name: 'Great Tusk (Max)', speed: 300 },
  { name: 'Gholdengo (Max)', speed: 293 },
  { name: 'Dragonite (Max)', speed: 284 },
  { name: 'Heatran (Max)', speed: 278 },
  { name: 'Kingambit (Max)', speed: 218 },
  { name: '0 Speed Torkoal', speed: 40, description: 'Min Speed' },
];

const SpeedTierAnalysis: React.FC<SpeedTierAnalysisProps> = ({ team, theme }) => {
  const tiers = useMemo(() => {
    const items: SpeedTierItem[] = [];

    // Add Team Members
    team.forEach((member) => {
      // Calculate Speed
      // 1. Base Speed
      const baseSpeed = member.stats?.find((s) => s.name === 'speed')?.value || 0;

      // 2. Calculate Stat
      let speed = calculateStat(
        'speed',
        baseSpeed,
        member.ivs?.speed ?? 31,
        member.evs?.speed ?? 0,
        100, // Assuming Lvl 100 for standard comparison against benchmarks
        member.selectedNature || 'Hardy'
      );

      // 3. Modifiers (Item)
      const item = (member.selectedItem ?? '').toLowerCase().replace(/[-\s]/g, '');
      const klutz = abilityKey(member.selectedAbility || member.abilities?.[0] || '') === 'klutz';
      if (!klutz && item === 'choicescarf') {
        speed = Math.floor(speed * 1.5);
      } else if ((!klutz && item === 'ironball') || trainingItems.has(item)) {
        speed = Math.floor(speed * 0.5);
      }

      // Modifiers (Ability) - Simplified
      // Unburden, Chlorophyll, etc. depend on conditions.
      // We will just show the "Active" speed.

      items.push({
        id: member.id.toString(),
        name: member.name,
        speed,
        isBenchmark: false,
        imageUrl: member.imageUrl,
        description:
          member.selectedNature && !matchNature(member.selectedNature)
            ? 'Unknown nature: assumed neutral'
            : undefined,
      });
    });

    BENCHMARKS.forEach((b, i) => {
      items.push({
        id: `benchmark-${i}`,
        name: b.name,
        speed: b.speed,
        isBenchmark: true,
        description: b.description,
      });
    });

    // Sort descending
    return items.sort((a, b) => b.speed - a.speed);
  }, [team]);

  if (team.length === 0) return null;

  return (
    <div className="analysis-block analysis-speeds">
      <div
        className={`px-4 py-3 border-b flex justify-between items-center ${theme === 'dark' ? 'border-white/10' : 'border-slate-100'}`}
      >
        <h3
          className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}
        >
          Speed Tiers (Lvl 100)
        </h3>
      </div>

      <div
        className="max-h-80 overflow-y-auto custom-scrollbar analysis-scroll"
        role="region"
        aria-label="Speed rankings"
        tabIndex={0}
      >
        <div className={`divide-y ${theme === 'dark' ? 'divide-white/5' : 'divide-slate-100'}`}>
          {tiers.map((item) => (
            <div key={item.id} className="speed-entry" data-roster={!item.isBenchmark}>
              <div className="w-9 font-bold text-right tabular-nums">{item.speed}</div>

              <div className="flex-1 flex items-center gap-3">
                {!item.isBenchmark && item.imageUrl && (
                  <img src={item.imageUrl} className="w-6 h-6 object-contain" alt="" />
                )}
                <div className="flex flex-col">
                  <span className="font-semibold capitalize">{item.name}</span>
                  {!item.isBenchmark && <span className="text-xs">Your team</span>}
                  {item.description && <span className="text-xs">{item.description}</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <p className="analysis-note">
        Level 100 with IVs, EVs, nature and common item modifiers. Conditional boosts are excluded.
      </p>
    </div>
  );
};

export default memo(SpeedTierAnalysis);
