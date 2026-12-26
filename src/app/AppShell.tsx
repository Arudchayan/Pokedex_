import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import AppHeader from '../components/layout/AppHeader';
import KeyboardShortcuts from '../components/layout/KeyboardShortcuts';
import CommandPalette from '../components/layout/CommandPalette';
import AppMain from './AppMain';
import AppModals from './AppModals';
import ComparisonBar from '../components/compare/ComparisonBar';
import { WalkthroughManager } from '../components/walkthrough';
import { useAppController } from './useAppController';
import { useComparisonSharer } from '../hooks/useComparisonSharer';
import { usePokemonDetailSharer } from '../hooks/usePokemonDetailSharer';
import { useToast } from '../context/ToastContext';
import { usePokemonStore } from '../store/usePokemonStore';
import {
  SW_OFFLINE_READY_EVENT,
  SW_UPDATE_AVAILABLE_EVENT,
  type ServiceWorkerUpdateEventDetail,
} from '../utils/swEvents';
import { loadWalkersSettings } from '../pets/walkersSettings';
import { onWalkersSettingsChanged } from '../pets/walkersEvents';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { useReducedData } from '../hooks/useReducedData';

const PokemonWalkersOverlay = lazy(() => import('../components/shared/PokemonWalkersOverlay'));

/** Mount walkers only when enabled so the sprite pack stays out of the initial bundle. */
function WalkersHost() {
  const [settings, setSettings] = useState(loadWalkersSettings);
  const reducedMotion = usePrefersReducedMotion();
  const reducedData = useReducedData();

  useEffect(() => onWalkersSettingsChanged(() => setSettings(loadWalkersSettings())), []);

  if (!settings.enabled || !settings.count || reducedMotion || reducedData) return null;

  return (
    <Suspense fallback={null}>
      <PokemonWalkersOverlay settings={settings} />
    </Suspense>
  );
}

/** Approx ComparisonBar height (padding + sprite row) excluding safe-area. */
const COMPARISON_BAR_HEIGHT = '5.5rem';

export default function AppShell() {
  const controller = useAppController();
  const [teamAnchor, setTeamAnchor] = useState<HTMLSpanElement | null>(null);
  const { theme, isCyberpunk, handleRandomPokemon } = controller;
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [showUpdateBanner, setShowUpdateBanner] = useState(false);
  const [isApplyingUpdate, setIsApplyingUpdate] = useState(false);
  const updateRef = useRef<(() => Promise<void>) | null>(null);
  const { addToast } = useToast();
  const hasComparisonBar = usePokemonStore((s) => s.comparisonList.length > 0);

  // Handle shareable comparison and detail URLs
  useComparisonSharer();
  usePokemonDetailSharer({
    selectedPokemonId: controller.selectedPokemonId,
    onSelect: controller.handleSelectPokemon,
  });

  useEffect(() => {
    const onUpdateAvailable = (event: Event) => {
      const customEvent = event as CustomEvent<ServiceWorkerUpdateEventDetail>;
      updateRef.current = customEvent.detail?.applyUpdate ?? null;
      setShowUpdateBanner(true);
      addToast('A new app version is available.', 'info', 4000);
    };

    const onOfflineReady = () => {
      addToast('Offline mode is ready.', 'success', 3500);
    };

    window.addEventListener(SW_UPDATE_AVAILABLE_EVENT, onUpdateAvailable);
    window.addEventListener(SW_OFFLINE_READY_EVENT, onOfflineReady);
    return () => {
      window.removeEventListener(SW_UPDATE_AVAILABLE_EVENT, onUpdateAvailable);
      window.removeEventListener(SW_OFFLINE_READY_EVENT, onOfflineReady);
    };
  }, [addToast]);

  const handleApplyUpdate = async () => {
    if (isApplyingUpdate) return;
    setIsApplyingUpdate(true);
    try {
      if (updateRef.current) {
        await updateRef.current();
      } else {
        window.location.reload();
      }
    } catch {
      window.location.reload();
    }
  };

  const chromeBottomOffset = hasComparisonBar
    ? `calc(${COMPARISON_BAR_HEIGHT} + env(safe-area-inset-bottom, 0px))`
    : '0px';

  return (
    <div
      className={`guide-shell min-h-screen ${isCyberpunk ? 'cyber-scanlines' : ''}`}
      style={{ ['--chrome-bottom-offset' as string]: chromeBottomOffset }}
    >
      <a
        href="#main-content"
        className={`sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-notification focus:rounded-md focus:px-4 focus:py-2 focus:font-bold focus:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${
          isCyberpunk
            ? 'focus:bg-white focus:text-slate-950 focus-visible:outline-cyan-300'
            : theme === 'dark'
              ? 'focus:bg-white focus:text-slate-950 focus-visible:outline-white'
              : 'focus:bg-slate-900 focus:text-white focus-visible:outline-slate-900'
        }`}
      >
        Skip to content
      </a>
      <KeyboardShortcuts
        onRandom={handleRandomPokemon}
        isPaletteOpen={isPaletteOpen}
        onTogglePalette={() => setIsPaletteOpen((open) => !open)}
        appModalOpen={
          controller.selectedPokemonId !== null ||
          Object.values(controller.modals).some((modal) => modal.show)
        }
      />

      <AppHeader onRandomPokemon={handleRandomPokemon} teamAnchorRef={setTeamAnchor} />

      <WalkersHost />
      <AppMain controller={controller} teamAnchor={teamAnchor} />

      {showUpdateBanner && (
        <div
          className={`sticky bottom-0 z-40 mx-auto mt-4 flex w-[min(720px,95%)] items-center justify-between gap-3 rounded-xl border px-4 py-3 shadow-lg ${
            theme === 'dark'
              ? 'border-cyan-400/40 bg-slate-900/95 text-slate-100'
              : 'border-cyan-600/30 bg-white/95 text-slate-900'
          }`}
          role="status"
          aria-live="polite"
        >
          <span className="text-sm">Update available. Refresh to get the latest fixes.</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowUpdateBanner(false)}
              className="rounded-md px-3 py-1.5 text-xs font-semibold opacity-80 hover:opacity-100"
            >
              Later
            </button>
            <button
              type="button"
              onClick={handleApplyUpdate}
              disabled={isApplyingUpdate}
              className="rounded-md bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-primary-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isApplyingUpdate ? 'Updating...' : 'Refresh'}
            </button>
          </div>
        </div>
      )}

      <AppModals controller={controller} />
      <ComparisonBar />
      <CommandPalette
        isOpen={isPaletteOpen}
        onClose={() => setIsPaletteOpen(false)}
        controller={controller}
      />
      <WalkthroughManager />
    </div>
  );
}
