import React, { useMemo, useState } from 'react';
import { useToast } from '../../context/ToastContext';
import { loadWalkersSettings, saveWalkersSettings } from '../../pets/walkersSettings';
import type { WalkersSettings } from '../../pets/walkersTypes';
import { listAvailableSpecies } from '../../pets/walkersPack';
import { notifyWalkersSettingsChanged } from '../../pets/walkersEvents';
import Modal from '../base/Modal';
import PokemonGardenSelector from './PokemonGardenSelector';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import { useReducedData } from '../../hooks/useReducedData';

interface PokemonWalkersSettingsModalProps {
  onClose: () => void;
}

const PokemonWalkersSettingsModal: React.FC<PokemonWalkersSettingsModalProps> = ({ onClose }) => {
  const { addToast } = useToast();
  const [settings, setSettings] = useState<WalkersSettings>(() => loadWalkersSettings());

  const speciesOptions = useMemo(() => listAvailableSpecies(), []);

  const reducedMotion = usePrefersReducedMotion();
  const reducedData = useReducedData();

  const save = () => {
    const saved = saveWalkersSettings(settings);
    notifyWalkersSettingsChanged();
    if (saved) addToast('Pokemon Walkers settings saved.', 'success');
    else addToast('Walker settings will last until you reload this tab.', 'warning');
  };

  const toggleEnabled = () => {
    if (!settings.enabled && reducedMotion) {
      addToast(
        'Walkers are disabled because “Reduce motion” is enabled in your OS/browser.',
        'warning'
      );
      return;
    }
    setSettings((s) => ({ ...s, enabled: !s.enabled }));
  };

  return (
    <Modal isOpen={true} onClose={onClose} title="Pokemon Walkers Settings" size="md">
      <p className="text-sm text-[var(--guide-muted)] mb-4">
        Turn walkers on or off here. The GIF button pauses cards, profiles and roster previews. Your
        preferences stay in this browser.
      </p>

      {(reducedMotion || reducedData) && (
        <div className="mt-4 rounded-xl border border-yellow-400/30 bg-yellow-500/10 p-4 text-sm text-yellow-900 dark:text-yellow-200">
          {reducedMotion
            ? 'Walkers are paused while Reduce Motion is on.'
            : 'Walkers are paused to save data.'}
        </div>
      )}

      <div className="mt-6 grid gap-6 text-[var(--guide-ink)]">
        <button
          type="button"
          onClick={toggleEnabled}
          aria-pressed={settings.enabled}
          className="flex items-center justify-between gap-4 rounded-xl border border-[var(--guide-line)] bg-[var(--guide-soft)] p-4 text-left font-bold hover:border-[var(--guide-accent)]"
        >
          Enable Walkers
          <span
            aria-hidden="true"
            className={`flex w-12 shrink-0 rounded-full border-2 border-current p-1 ${
              settings.enabled
                ? 'justify-end bg-[var(--guide-active)] text-[var(--guide-accent)]'
                : 'justify-start bg-[var(--guide-panel)] text-[var(--guide-muted)]'
            }`}
          >
            <span className="h-5 w-5 rounded-full border-2 border-current bg-current" />
          </span>
        </button>

        <div className="grid gap-4 rounded-xl border border-[var(--guide-line)] bg-[var(--guide-panel)] p-4">
          <div className="grid gap-2">
            <label className="text-sm font-bold" htmlFor="walkers-placement">
              Placement
            </label>
            <select
              id="walkers-placement"
              className="min-h-11 w-full rounded-lg border border-[var(--guide-line)] bg-[var(--guide-soft)] px-3"
              aria-describedby="walkers-placement-help"
              value={settings.placement}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  placement: e.target.value === 'catalog' ? 'catalog' : 'bottom',
                }))
              }
            >
              <option value="bottom">Bottom of screen</option>
              <option value="catalog">Above catalog</option>
            </select>
            <p className="text-sm text-[var(--guide-muted)]" id="walkers-placement-help">
              {settings.placement === 'catalog'
                ? 'Walkers have their own space below search and scroll away with the page.'
                : 'Walkers stay in view as you scroll. Turn off dragging to tap through them.'}
            </p>
          </div>
          <div className="grid gap-2">
            <label className="text-sm font-bold" htmlFor="walkers-count">
              Number of walkers (0–24)
            </label>
            <input
              id="walkers-count"
              type="number"
              min={0}
              max={24}
              value={settings.count}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  count: Math.max(0, Math.round(Number(e.target.value) || 0)),
                }))
              }
              className="w-full rounded-lg border border-[var(--guide-line)] bg-[var(--guide-soft)] px-3 py-2"
            />
            <p className="text-xs text-[var(--guide-muted)]">
              Note: very large counts can reduce performance.
            </p>
          </div>

          <div className="grid gap-2">
            <label className="text-sm font-bold" htmlFor="walkers-speed">
              Speed (px/sec)
            </label>
            <input
              id="walkers-speed"
              type="number"
              min={10}
              max={220}
              value={Math.round(settings.speedPxPerSec)}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  speedPxPerSec: Math.max(10, Math.min(220, Number(e.target.value) || 50)),
                }))
              }
              className="w-full rounded-lg border border-[var(--guide-line)] bg-[var(--guide-soft)] px-3 py-2"
            />
          </div>

          <div className="grid gap-2">
            <label className="text-sm font-bold" htmlFor="walkers-spriteSize">
              Sprite size (px)
            </label>
            <input
              id="walkers-spriteSize"
              type="number"
              min={12}
              max={256}
              value={settings.spriteSizePx}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  spriteSizePx: Math.max(
                    12,
                    Math.min(256, Math.round(Number(e.target.value) || 48))
                  ),
                }))
              }
              className="w-full rounded-lg border border-[var(--guide-line)] bg-[var(--guide-soft)] px-3 py-2"
            />
          </div>

          <div className="grid gap-2">
            <label className="text-sm font-bold" htmlFor="walkers-height">
              Playground height (px)
            </label>
            <input
              id="walkers-height"
              type="number"
              min={90}
              max={260}
              value={settings.playgroundHeightPx}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  playgroundHeightPx: Math.max(90, Math.min(260, Number(e.target.value) || 150)),
                }))
              }
              className="w-full rounded-lg border border-[var(--guide-line)] bg-[var(--guide-soft)] px-3 py-2"
            />
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border border-[var(--guide-line)] bg-[var(--guide-soft)] p-3">
            <span>
              <span className="block font-bold">Interactive</span>
              <span className="text-sm text-[var(--guide-muted)]">
                Drag a walker or tap it, then tap the walking area to place it. Tap the same walker
                again to cancel. Use arrow keys to move, Enter to resume or Escape to cancel.
              </span>
            </span>
            <input
              type="checkbox"
              className="h-6 w-6 shrink-0"
              checked={settings.interactive}
              onChange={(e) => setSettings((s) => ({ ...s, interactive: e.target.checked }))}
            />
          </label>
        </div>

        <div className="grid min-w-0 gap-4 rounded-xl border border-[var(--guide-line)] bg-[var(--guide-panel)] p-4">
          <div className="grid gap-2">
            <label className="text-sm font-bold" htmlFor="walkers-baseurl">
              Asset base URL
            </label>
            <input
              id="walkers-baseurl"
              type="text"
              value={settings.assetBaseUrl}
              onChange={(e) => setSettings((s) => ({ ...s, assetBaseUrl: e.target.value }))}
              className="w-full rounded-lg border border-[var(--guide-line)] bg-[var(--guide-soft)] px-3 py-2"
              placeholder="https://raw.githubusercontent.com/Arudchayan/vscode-pokemon/main"
            />
            <p className="text-xs text-[var(--guide-muted)]">
              Uses your fork on GitHub. We only request <code>default_idle_8fps.gif</code> and{' '}
              <code>default_walk_8fps.gif</code>.
            </p>
          </div>

          <div className="grid gap-2">
            <div className="text-sm font-bold">Roster</div>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="walkers-roster"
                  checked={settings.rosterMode === 'random'}
                  onChange={() => setSettings((s) => ({ ...s, rosterMode: 'random' }))}
                />
                Random
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="walkers-roster"
                  checked={settings.rosterMode === 'choose'}
                  onChange={() => setSettings((s) => ({ ...s, rosterMode: 'choose' }))}
                />
                Choose
              </label>
            </div>
          </div>

          {settings.rosterMode === 'choose' && (
            <div className="grid gap-2">
              <div className="text-sm font-bold">Choose species</div>
              <PokemonGardenSelector
                value={settings.chosenSpecies}
                onChange={(selected) => setSettings((s) => ({ ...s, chosenSpecies: selected }))}
                options={speciesOptions}
                placeholder="Search and select Pokemon..."
              />
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => {
              save();
              onClose();
            }}
            className="min-h-11 rounded-lg bg-[var(--guide-accent)] px-4 py-2 font-bold text-[var(--guide-paper)] hover:underline"
          >
            Save
          </button>
          <button
            type="button"
            onClick={save}
            className="rounded-lg border border-[var(--guide-line)] px-4 py-2 font-bold hover:bg-[var(--guide-soft)]"
          >
            Apply (keep open)
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default PokemonWalkersSettingsModal;
