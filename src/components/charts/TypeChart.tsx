import { memo, useId } from 'react';
import { TYPE_COLORS, TYPE_RELATIONS } from '../../constants';
import TypeBadge from './TypeBadge';
import Modal from '../base/Modal';

const ALL_TYPES = Object.keys(TYPE_COLORS);
const outcomes: Record<number, { symbol: string; description: string; color: string }> = {
  2: { symbol: '2×', description: 'Super effective', color: 'text-green-800 dark:text-green-400' },
  0.5: { symbol: '½×', description: 'Not very effective', color: 'text-red-800 dark:text-red-300' },
  0: { symbol: '0×', description: 'No effect', color: 'text-slate-600 dark:text-slate-300' },
  1: { symbol: '1×', description: 'Normal (blank)', color: 'text-slate-700 dark:text-slate-200' },
};

function ChartLabel({ type }: { type: string }) {
  return <TypeBadge type={type} className="w-full max-w-20 !min-w-0 !px-1 whitespace-nowrap" />;
}

function TypeChart({ onClose }: { onClose: () => void }) {
  const legendId = useId();

  return (
    <Modal isOpen onClose={onClose} title="Type Effectiveness Chart" size="full">
      <div
        id={legendId}
        className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-700 dark:text-slate-200"
      >
        <p>Rows attack. Columns defend.</p>
        {[2, 0.5, 0, 1].map((value) => {
          const { symbol, description, color } = outcomes[value];
          return (
            <span key={value} className={color}>
              <strong>{symbol}</strong> {description}
            </span>
          );
        })}
        <p className="min-[1400px]:hidden">Scroll sideways for more defenders.</p>
      </div>
      <div
        role="region"
        aria-label="Type matchups"
        aria-describedby={legendId}
        tabIndex={0}
        className="overflow-auto pr-px pb-px mb-12 sm:mb-0 max-h-[max(10rem,calc(90dvh-18rem))] sm:max-h-[max(10rem,calc(90dvh-13rem))] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300"
      >
        <table
          aria-label="Attack damage by defending type"
          className="w-full min-w-[77.5rem] sm:min-w-[80rem] table-fixed border-separate border-spacing-0 text-center text-sm"
        >
          <thead>
            <tr>
              <th className="sticky left-0 top-0 z-20 w-20 bg-white dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-200">
                ATK \ DEF
              </th>
              {ALL_TYPES.map((type) => (
                <th
                  key={type}
                  scope="col"
                  className="sticky top-0 z-10 bg-white dark:bg-slate-900 px-0.5 py-1"
                >
                  <ChartLabel type={type} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ALL_TYPES.map((attacker) => (
              <tr key={attacker} className="hover:bg-slate-50 dark:hover:bg-white/5">
                <th scope="row" className="sticky left-0 bg-white dark:bg-slate-900 px-1 py-0.5">
                  <ChartLabel type={attacker} />
                </th>
                {ALL_TYPES.map((defender) => {
                  const value = TYPE_RELATIONS[attacker]?.[defender] ?? 1;
                  const { symbol, color } = outcomes[value];
                  return (
                    <td
                      key={defender}
                      aria-label={`${attacker} attacking ${defender}: ${value} times damage`}
                      className={`border-l border-t border-slate-200 dark:border-white/10 font-bold ${color}`}
                    >
                      {value !== 1 && symbol}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}

export default memo(TypeChart);
