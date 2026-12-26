import React, { useState, useMemo, useId } from 'react';
import { usePokemon } from '../../context/PokemonContext';
import {
  GENERATIONS,
  SHINY_METHODS,
  SPARKLING_POWER_LEVELS,
  GenerationKey,
  SparklingPowerLevel,
  calculateShinyOdds,
  isShinyCharmAvailable,
  resolveShinyMethod,
} from '../../utils/shinyOddsUtils';
import Modal from '../base/Modal';
import { formFieldClasses } from '../shared/formFieldClasses';

interface ShinyOddsCalculatorProps {
  onClose: () => void;
}

const ShinyOddsCalculator: React.FC<ShinyOddsCalculatorProps> = ({ onClose }) => {
  const { theme } = usePokemon();
  const [generation, setGeneration] = useState<GenerationKey>('gen9');
  const [method, setMethod] = useState<string>('random');
  const [hasCharm, setHasCharm] = useState(false);
  const [sparklingPower, setSparklingPower] = useState<SparklingPowerLevel>(0); // Gen 9 only
  const charmLabelId = useId();
  const charmDescriptionId = useId();
  const sparklingLabelId = useId();
  const sparklingDescriptionId = useId();
  const selected = resolveShinyMethod(generation, method);
  const charmAvailable =
    isShinyCharmAvailable(generation) &&
    (generation === 'gen9' || selected?.charmOdds !== undefined);
  const charmActive = charmAvailable && hasCharm;

  // Reset method when generation changes
  const handleGenerationChange = (gen: GenerationKey) => {
    setGeneration(gen);
    const defaultMethod = SHINY_METHODS[gen]?.[0]?.id || 'random';
    setMethod(defaultMethod);
    setSparklingPower(0);
    // Drop the Charm where it does not exist so a stale selection cannot
    // silently re-apply when switching back to a supported generation.
    setHasCharm((current) => current && isShinyCharmAvailable(gen));
  };

  const currentMethods = SHINY_METHODS[generation] || [];
  // A removed method id (for example a stale selection) falls back to the
  // generation's first method instead of leaving the calculator in limbo.
  const activeMethod = selected?.id ?? 'random';
  const sparklingPowerAvailable = generation === 'gen9' && activeMethod !== 'masuda';
  const sparklingPowerActive = sparklingPowerAvailable && sparklingPower > 0;

  const handleMethodChange = (nextMethod: string) => {
    setMethod(nextMethod);
    if (
      generation !== 'gen9' &&
      resolveShinyMethod(generation, nextMethod)?.charmOdds === undefined
    )
      setHasCharm(false);
    // Sparkling Power only boosts wild encounters. Drop it for Masuda eggs so
    // the disabled control can never represent an ignored, applied bonus.
    if (nextMethod === 'masuda') setSparklingPower(0);
  };

  const result = useMemo(() => {
    return calculateShinyOdds(generation, activeMethod, hasCharm, sparklingPower);
  }, [generation, activeMethod, hasCharm, sparklingPower]);

  const percentage = (result.odds * 100).toFixed(4);

  // Background visual based on odds
  const getOddsColor = () => {
    if (result.odds >= 1 / 100) return 'text-purple-400'; // Very high
    if (result.odds >= 1 / 512) return 'text-pink-400'; // Masuda/good odds
    if (result.odds >= 1 / 1365) return 'text-blue-400'; // Charm odds
    return 'text-slate-400'; // Base odds
  };

  return (
    <Modal isOpen={true} onClose={onClose} title="Shiny Odds Calculator" size="md">
      <div className="space-y-6">
        {/* Generation Selection */}
        <div>
          <label className="block text-sm font-bold uppercase tracking-wider mb-2 opacity-70">
            Game Generation
          </label>
          <select
            value={generation}
            onChange={(e) => handleGenerationChange(e.target.value as GenerationKey)}
            className={`w-full p-3 rounded-lg border transition-colors appearance-none cursor-pointer ${formFieldClasses(theme)}`}
          >
            {Object.entries(GENERATIONS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {/* Method Selection */}
        <div>
          <span
            id="shiny-hunting-method-label"
            className="block text-sm font-bold uppercase tracking-wider mb-2 opacity-70"
          >
            Hunting Method
          </span>
          <div
            role="group"
            aria-labelledby="shiny-hunting-method-label"
            className="grid grid-cols-1 sm:grid-cols-2 gap-2"
          >
            {currentMethods.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={activeMethod === m.id}
                onClick={() => handleMethodChange(m.id)}
                className={`p-3 rounded-lg border text-left transition-all focus-visible:outline-none focus-visible:ring-2 ${
                  activeMethod === m.id
                    ? `bg-pink-500 text-white border-pink-500 shadow-lg shadow-pink-500/20 ${
                        theme === 'dark'
                          ? 'focus-visible:ring-white'
                          : 'focus-visible:ring-slate-900'
                      }`
                    : theme === 'dark'
                      ? 'bg-black/20 border-white/5 hover:bg-black/40 focus-visible:ring-pink-500'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100 focus-visible:ring-pink-500'
                }`}
              >
                <span className="block font-bold text-sm">{m.name}</span>
              </button>
            ))}
          </div>
          {selected?.note && <p className="mt-2 text-sm">{selected.note}</p>}
        </div>

        {/* Modifiers */}
        <div className="space-y-3">
          <label className="block text-sm font-bold uppercase tracking-wider mb-2 opacity-70">
            Modifiers
          </label>

          <label
            className={`flex items-center gap-3 p-3 rounded-lg border transition-colors ${
              !charmAvailable
                ? 'border-transparent bg-black/5'
                : charmActive
                  ? 'bg-yellow-500/10 border-yellow-500/50 cursor-pointer'
                  : 'border-transparent bg-black/5 hover:bg-black/10 cursor-pointer'
            }`}
          >
            <input
              type="checkbox"
              checked={charmActive}
              onChange={(e) => setHasCharm(e.target.checked)}
              disabled={!charmAvailable}
              aria-disabled={!charmAvailable}
              aria-labelledby={charmLabelId}
              aria-describedby={charmDescriptionId}
              className="w-5 h-5 rounded text-yellow-500 focus:ring-yellow-500 border-gray-500 bg-transparent disabled:cursor-not-allowed"
            />
            <div className="flex-1">
              <span
                id={charmLabelId}
                className={`font-bold block ${charmActive ? 'text-yellow-500' : ''}`}
              >
                Shiny Charm
              </span>
              <span id={charmDescriptionId} className="text-xs opacity-60">
                {!isShinyCharmAvailable(generation)
                  ? 'Not available in this generation. The Shiny Charm was introduced in Generation 5 (Black 2/White 2).'
                  : !charmAvailable
                    ? 'The Charm does not change this forced Shiny rate.'
                    : generation === 'gen5'
                      ? 'Available in Black 2 and White 2 only.'
                      : 'Increases the chance of a Shiny encounter.'}
              </span>
            </div>
            <span className="text-2xl">🗝️</span>
          </label>

          {generation === 'gen9' && (
            <div
              className={`p-3 rounded-lg border transition-colors ${
                sparklingPowerActive
                  ? 'bg-orange-500/10 border-orange-500/50'
                  : 'border-transparent bg-black/5'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="flex-1">
                  <span
                    id={sparklingLabelId}
                    className={`font-bold block ${sparklingPowerActive ? 'text-orange-500' : ''}`}
                  >
                    Sparkling Power
                  </span>
                  <span id={sparklingDescriptionId} className="text-xs opacity-60">
                    {sparklingPowerAvailable
                      ? 'Sandwich meal effect: adds one shiny roll per level to wild encounters.'
                      : 'Not applied to Masuda Method, because eggs are not wild encounters.'}
                  </span>
                </div>
                <span className="text-2xl" aria-hidden="true">
                  🥪
                </span>
              </div>
              <div
                role="group"
                aria-labelledby={sparklingLabelId}
                aria-describedby={sparklingDescriptionId}
                className="mt-3 grid grid-cols-4 gap-2"
              >
                {SPARKLING_POWER_LEVELS.map((level) => (
                  <button
                    key={level}
                    type="button"
                    aria-pressed={sparklingPower === level}
                    disabled={!sparklingPowerAvailable}
                    onClick={() => setSparklingPower(level)}
                    className={`py-2 rounded-md border text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-40 ${
                      sparklingPower === level
                        ? 'bg-orange-500 text-white border-orange-500'
                        : theme === 'dark'
                          ? 'bg-black/20 border-white/10 hover:bg-black/40 focus-visible:ring-orange-400'
                          : 'bg-white border-slate-200 hover:bg-slate-100 focus-visible:ring-orange-500'
                    }`}
                  >
                    {level === 0 ? 'Off' : `Lv. ${level}`}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Result Display */}
        <div
          className={`mt-6 p-6 rounded-xl border text-center relative overflow-hidden ${theme === 'dark' ? 'bg-black/40 border-white/10' : 'bg-slate-100 border-slate-200'}`}
        >
          <div className="absolute top-0 right-0 p-24 bg-pink-500/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none"></div>

          <p className="text-sm uppercase tracking-widest opacity-60 font-bold mb-1">
            Estimated Odds
          </p>
          <div className={`text-5xl font-black tracking-tight mb-2 ${getOddsColor()}`}>
            {result.text}
          </div>
          {activeMethod !== 'wormhole' && (
            <p className="text-sm font-mono opacity-50">{percentage}%</p>
          )}
          <p className="mt-2 text-xs">
            Rounded estimates for eligible encounters only. Shiny locks and special events are
            excluded.
            {['gen4', 'gen5', 'gen9'].includes(generation) &&
              activeMethod !== 'radar' &&
              ' Multiple rolls use a linear approximation.'}
          </p>
        </div>
      </div>
    </Modal>
  );
};

export default ShinyOddsCalculator;
