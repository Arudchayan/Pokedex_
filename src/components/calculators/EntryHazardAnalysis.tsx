import React, { useMemo, memo } from 'react';
import { TeamMember } from '../../types';
import { TYPE_RELATIONS } from '../../constants';
import { abilityKey } from '../../utils/teamAbility';

interface EntryHazardAnalysisProps {
  team: TeamMember[];
  theme: 'dark' | 'light';
}

const EntryHazardAnalysis: React.FC<EntryHazardAnalysisProps> = ({ team, theme }) => {
  const analysis = useMemo(() => {
    return team.map((member) => {
      // Use the editor's default when no explicit choice is stored.
      const ability = abilityKey(member.selectedAbility || member.abilities?.[0] || '');
      const item =
        ability === 'klutz' ? '' : (member.selectedItem ?? '').toLowerCase().replace(/[-\s]/g, '');
      const hasHeavyDutyBoots = item === 'heavydutyboots';
      const hasMagicGuard = ability === 'magic-guard';

      const isFlying = member.types.some((t) => t.toLowerCase() === 'flying');
      const isGrounded =
        item === 'ironball' || (!isFlying && ability !== 'levitate' && item !== 'airballoon');

      const isPoison = member.types.some((t) => t.toLowerCase() === 'poison');
      const isSteel = member.types.some((t) => t.toLowerCase() === 'steel');

      // --- Stealth Rock ---
      // Rock effectiveness against the pokemon
      let rockWeakness = 1;
      member.types.forEach((t) => {
        // TYPE_RELATIONS[attacker][defender]
        rockWeakness *= TYPE_RELATIONS['rock'][t.toLowerCase()] ?? 1;
      });

      let stealthRockDamage = 12.5 * rockWeakness;
      let stealthRockStatus = `${stealthRockDamage}%`;

      if (hasHeavyDutyBoots || hasMagicGuard) {
        stealthRockDamage = 0;
        stealthRockStatus = 'Immune';
      }

      // --- Spikes ---
      // Grounded pokemon take damage.
      // Immune if: Not grounded OR Magic Guard OR Heavy-Duty Boots
      let spikesStatus = 'Susceptible';
      if (hasHeavyDutyBoots || hasMagicGuard || !isGrounded) {
        spikesStatus = 'Immune';
      }

      // Grounded Poison types remove Toxic Spikes even through Heavy-Duty Boots.
      let toxicSpikesStatus = 'Susceptible';
      if (isPoison && isGrounded) {
        toxicSpikesStatus = 'Absorbs';
      } else if (
        hasHeavyDutyBoots ||
        !isGrounded ||
        isSteel ||
        ['immunity', 'comatose', 'purifying-salt', 'pastel-veil'].includes(ability)
      ) {
        toxicSpikesStatus = 'Immune';
      } else if (hasMagicGuard) {
        toxicSpikesStatus = 'Poisoned, no damage';
      }

      let stickyWebStatus = '-1 Speed';
      if (hasHeavyDutyBoots || !isGrounded) {
        stickyWebStatus = 'Immune';
      } else if (ability === 'contrary') {
        stickyWebStatus = '+1 Speed';
      } else if (
        item === 'clearamulet' ||
        ['clear-body', 'white-smoke', 'full-metal-body', 'mirror-armor'].includes(ability)
      ) {
        stickyWebStatus = 'Immune';
      } else if (ability === 'simple') {
        stickyWebStatus = '-2 Speed';
      }

      return {
        member,
        stealthRock: {
          damage: stealthRockDamage,
          status: stealthRockStatus,
          weakness: rockWeakness,
        },
        spikes: { status: spikesStatus },
        toxicSpikes: { status: toxicSpikesStatus },
        stickyWeb: { status: stickyWebStatus },
      };
    });
  }, [team]);

  if (team.length === 0) return null;

  return (
    <div
      className={`mt-4 rounded-xl border overflow-hidden ${theme === 'dark' ? 'bg-black/20 border-white/10' : 'bg-white border-slate-200'}`}
    >
      <div
        className={`px-4 py-3 border-b flex justify-between items-center ${theme === 'dark' ? 'border-white/10' : 'border-slate-100'}`}
      >
        <h3
          className={`text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}
        >
          <span className="text-lg">🚧</span> Entry Hazard Analysis
        </h3>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr
              className={`text-xs uppercase tracking-wider ${theme === 'dark' ? 'text-slate-500 bg-white/5' : 'text-slate-400 bg-slate-50'}`}
            >
              <th className="p-3 font-semibold">Pokemon</th>
              <th className="p-3 font-semibold text-center">Stealth Rock</th>
              <th className="p-3 font-semibold text-center">Spikes</th>
              <th className="p-3 font-semibold text-center">Toxic Spikes</th>
              <th className="p-3 font-semibold text-center">Sticky Web</th>
            </tr>
          </thead>
          <tbody
            className={`divide-y text-xs font-medium ${theme === 'dark' ? 'divide-white/5' : 'divide-slate-100'}`}
          >
            {analysis.map(({ member, stealthRock, spikes, toxicSpikes, stickyWeb }) => (
              <tr
                key={member.id}
                className={`transition-colors ${theme === 'dark' ? 'hover:bg-white/5' : 'hover:bg-slate-50'}`}
              >
                <td className="p-3 flex items-center gap-2">
                  <img
                    src={member.imageUrl || undefined}
                    className="w-8 h-8 object-contain"
                    alt={member.name}
                  />
                  <span className={theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}>
                    {member.name}
                  </span>
                </td>

                {/* Stealth Rock */}
                <td className="p-3 text-center">
                  <span
                    className={`px-2 py-1 rounded ${
                      stealthRock.status === 'Immune'
                        ? theme === 'dark'
                          ? 'bg-green-500/20 text-green-400'
                          : 'bg-green-100 text-green-700'
                        : stealthRock.damage >= 25
                          ? theme === 'dark'
                            ? 'bg-red-500/20 text-red-400 font-bold'
                            : 'bg-red-100 text-red-700 font-bold'
                          : theme === 'dark'
                            ? 'text-slate-400'
                            : 'text-slate-600'
                    }`}
                  >
                    {stealthRock.status}
                  </span>
                </td>

                {/* Spikes */}
                <td className="p-3 text-center">
                  <span
                    className={`px-2 py-1 rounded ${
                      spikes.status === 'Immune'
                        ? theme === 'dark'
                          ? 'bg-green-500/20 text-green-400'
                          : 'bg-green-100 text-green-700'
                        : theme === 'dark'
                          ? 'text-slate-400'
                          : 'text-slate-600'
                    }`}
                  >
                    {spikes.status}
                  </span>
                </td>

                {/* Toxic Spikes */}
                <td className="p-3 text-center">
                  <span
                    className={`px-2 py-1 rounded ${
                      toxicSpikes.status === 'Absorbs'
                        ? theme === 'dark'
                          ? 'bg-purple-500/20 text-purple-400 font-bold'
                          : 'bg-purple-100 text-purple-700 font-bold'
                        : toxicSpikes.status === 'Immune'
                          ? theme === 'dark'
                            ? 'bg-green-500/20 text-green-400'
                            : 'bg-green-100 text-green-700'
                          : theme === 'dark'
                            ? 'text-slate-400'
                            : 'text-slate-600'
                    }`}
                  >
                    {toxicSpikes.status}
                  </span>
                </td>

                {/* Sticky Web */}
                <td className="p-3 text-center">
                  <span
                    className={`px-2 py-1 rounded ${
                      stickyWeb.status === 'Immune'
                        ? theme === 'dark'
                          ? 'bg-green-500/20 text-green-400'
                          : 'bg-green-100 text-green-700'
                        : theme === 'dark'
                          ? 'text-slate-400'
                          : 'text-slate-600'
                    }`}
                  >
                    {stickyWeb.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="sticky left-0 text-xs text-[var(--guide-muted)] p-3">
          Modern switch-in estimates use the selected ability or the first listed one. Field
          effects, existing status and reactions after entry are excluded.
        </p>
      </div>
      <div
        className={`px-3 py-2 text-[10px] text-center border-t italic ${
          theme === 'dark'
            ? 'bg-white/5 border-white/10 text-slate-500'
            : 'bg-slate-50 border-slate-100 text-slate-400'
        }`}
      >
        Calculations account for Types, Items (e.g. Heavy-Duty Boots, Air Balloon), and Abilities
        (e.g. Levitate, Magic Guard).
      </div>
    </div>
  );
};

export default memo(EntryHazardAnalysis);
