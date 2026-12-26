import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import { useShortcutStore } from '../../store/useShortcutStore';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useShallow } from 'zustand/react/shallow';
import { usePokemonUI } from '../../context/PokemonContext';
import { usePokemonStore } from '../../store/usePokemonStore';
import { useModalStore } from '../../store/useModalStore';
import { useAchievements } from '../../context/AchievementContext';
import { useFocusTrap, useMediaQuery } from '../../hooks';
import ThemeSelector from './ThemeSelector';
import { toolGroups, ToolIcon } from './toolDirectory';
import { openWalkthroughModal } from '../walkthrough/WalkthroughManager';
import {
  playUISound,
  toggleAudio as toggleAudioService,
  isAudioEnabled,
} from '../../services/soundService';

interface MobileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onRandomPokemon: () => void;
}

const MobileDrawer: React.FC<MobileDrawerProps> = ({ isOpen, onClose, onRandomPokemon }) => {
  const drawerRef = useRef<HTMLDivElement>(null);
  const firstItemRef = useRef<HTMLButtonElement>(null);
  const themeLabelId = useId();
  const isDesktop = useMediaQuery('(min-width: 768px)');

  // UI state from stores / context
  const { theme, isCyberpunk, isShiny } = usePokemonUI();
  const comparisonListLength = usePokemonStore((s) => s.comparisonList.length);
  const { unlockAchievement } = useAchievements();

  // Local audio state
  const [audioEnabled, setAudioEnabled] = useState(isAudioEnabled());

  const handleToggleAudio = useCallback(() => {
    const newState = toggleAudioService();
    setAudioEnabled(newState);
    playUISound('click');
  }, []);

  // Modal actions (all stable references, only subscribed via useShallow)
  const {
    openMoveDex,
    openAbilityDex,
    openItemDex,
    openBreedingCalc,
    openCatchCalc,
    openNatureChart,
    openTypeChart,
    openDataManagement,
    openWalkersSettings,
    openGameHub,
    openDamageCalc,
    openStatCalc,
    openShinyCalc,
    openComparison,
    openAchievements,
  } = useModalStore(
    useShallow((s) => ({
      openMoveDex: s.openMoveDex,
      openAbilityDex: s.openAbilityDex,
      openItemDex: s.openItemDex,
      openBreedingCalc: s.openBreedingCalc,
      openCatchCalc: s.openCatchCalc,
      openNatureChart: s.openNatureChart,
      openTypeChart: s.openTypeChart,
      openDataManagement: s.openDataManagement,
      openWalkersSettings: s.openWalkersSettings,
      openGameHub: s.openGameHub,
      openDamageCalc: s.openDamageCalc,
      openStatCalc: s.openStatCalc,
      openShinyCalc: s.openShinyCalc,
      openComparison: s.openComparison,
      openAchievements: s.openAchievements,
    }))
  );

  // Achievement wrappers
  const handleToggleShiny = () => {
    usePokemonStore.getState().toggleShiny();
    unlockAchievement('shiny_hunter');
  };

  const handleShowBreeding = () => {
    openBreedingCalc();
    unlockAchievement('breeder');
  };

  const handleShowDamageCalc = () => {
    openDamageCalc();
    unlockAchievement('strategist');
  };

  const handleShowTypeChart = () => {
    openTypeChart();
    unlockAchievement('strategist');
  };

  const handleShowGameHub = () => {
    openGameHub();
    unlockAchievement('knowledge_seeker');
  };

  // Trap focus inside the open drawer and restore it to the trigger on close.
  useFocusTrap({
    active: isOpen,
    containerRef: drawerRef,
    initialFocusRef: firstItemRef,
    onEscape: onClose,
  });

  // The panel is display:none from md up. Close it instead of leaving the
  // trap active over a hidden dialog, which would keep the page inert.
  useEffect(() => {
    if (isDesktop && isOpen) onClose();
  }, [isDesktop, isOpen, onClose]);

  useBodyScrollLock(isOpen);

  const handleItemClick = (callback: () => void) => {
    callback();
    onClose();
  };

  const isDark = theme === 'dark' || isCyberpunk;

  const sections = toolGroups(
    {
      move: openMoveDex,
      keyboard: useShortcutStore.getState().openHelp,
      ability: openAbilityDex,
      item: openItemDex,
      nature: openNatureChart,
      type: handleShowTypeChart,
      damage: handleShowDamageCalc,
      stat: openStatCalc,
      catch: openCatchCalc,
      breed: handleShowBreeding,
      shiny: openShinyCalc,
      game: handleShowGameHub,
      award: openAchievements,
      guide: openWalkthroughModal,
      walk: openWalkersSettings,
      data: openDataManagement,
    },
    [
      {
        label: isShiny ? 'Shiny Mode: ON' : 'Shiny Mode: OFF',
        icon: 'shiny',
        onClick: handleToggleShiny,
        pressed: isShiny,
      },
      {
        label: audioEnabled ? 'Sound: ON' : 'Sound: OFF',
        icon: 'sound',
        onClick: handleToggleAudio,
        pressed: audioEnabled,
      },
      { label: 'Random Pokémon', icon: 'random', onClick: onRandomPokemon },
    ],
    comparisonListLength > 0
      ? { label: `Compare (${comparisonListLength})`, icon: 'compare', onClick: openComparison }
      : undefined
  );

  // Base style classes
  const backdropClass = `fixed inset-0 z-drawer-backdrop bg-black/50 backdrop-blur-sm transition-opacity duration-300 md:hidden ${
    isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
  }`;

  const panelBg = isCyberpunk
    ? 'bg-gradient-to-b from-[#141428] to-[#1e1e3c] border-r-2 border-cyan-500/40'
    : 'directory-drawer';

  const drawerClass = `fixed z-drawer flex w-80 max-w-full flex-col shadow-2xl transform transition-transform duration-300 ease-out md:hidden overscroll-contain ${panelBg} ${
    isOpen ? 'translate-x-0' : '-translate-x-full'
  }`;

  const drawerStyle: React.CSSProperties = {
    top: 0,
    left: 0,
    bottom: 0,
    height: '100dvh',
  };

  const drawerContent = (
    <div data-testid="mobile-drawer-root" inert={!isOpen}>
      {/* Backdrop */}
      <div
        className={backdropClass}
        onClick={onClose}
        aria-hidden="true"
        data-testid="mobile-drawer-backdrop"
      />

      {/* Drawer panel */}
      <div
        ref={drawerRef}
        className={drawerClass}
        style={drawerStyle}
        role="dialog"
        aria-modal="true"
        aria-label="Navigation menu"
        aria-hidden={!isOpen}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between px-4 py-4 border-b ${
            isCyberpunk ? 'border-cyan-500/30' : isDark ? 'border-white/10' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <ToolIcon name="guide" />
            <span
              className={`text-lg font-bold ${
                isCyberpunk ? 'text-cyan-300' : isDark ? 'text-white' : 'text-slate-900'
              }`}
            >
              Pokédex tools
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-2 rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${
              isDark
                ? 'text-slate-400 hover:text-white hover:bg-white/10'
                : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
            }`}
            aria-label="Close menu"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* Appearance stays outside the scroll area so the theme panel is not clipped */}
        <div className="shrink-0">
          <div
            className={`flex items-center justify-between gap-3 pl-3 ${
              isCyberpunk ? 'pr-0' : 'pr-3'
            } py-1 border-b ${
              isCyberpunk ? 'border-cyan-500/20' : isDark ? 'border-white/10' : 'border-slate-200'
            }`}
            role="group"
            aria-labelledby={themeLabelId}
            data-tour="theme-mobile"
          >
            <span
              id={themeLabelId}
              className={`flex items-center gap-3 text-sm font-medium ${
                isCyberpunk ? 'text-cyan-300' : isDark ? 'text-slate-200' : 'text-slate-700'
              }`}
            >
              Theme
            </span>
            {/* Nudge past the 2px cyberpunk border so the 20rem panel starts on-screen */}
            <div className={isCyberpunk ? '-mr-0.5' : undefined}>
              <ThemeSelector />
            </div>
          </div>
        </div>

        {/* Sections */}
        <nav
          data-cyberpunk={isCyberpunk}
          className="directory-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain"
        >
          {sections.map((section, sIdx) => (
            <div
              className="directory-group"
              key={section.title}
              role="group"
              aria-label={section.title}
            >
              <p className="directory-title" aria-hidden="true">
                {section.title}
              </p>
              {section.items.map((item, iIdx) => (
                <button
                  key={item.label}
                  ref={sIdx === 0 && iIdx === 0 ? firstItemRef : undefined}
                  type="button"
                  onClick={() => handleItemClick(item.onClick)}
                  className="directory-item"
                  aria-pressed={item.pressed !== undefined ? item.pressed : undefined}
                >
                  <ToolIcon name={item.icon} />
                  <span className="flex-1">{item.label}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return null;

  // Portal out of the header: its backdrop-filter makes it a containing block
  // for fixed descendants, which would clip the backdrop to the header height.
  return ReactDOM.createPortal(drawerContent, document.body);
};

export default MobileDrawer;
