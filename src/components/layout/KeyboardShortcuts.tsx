import React, { useEffect, useState } from 'react';
import { usePokemon } from '../../context/PokemonContext';
import { usePokemonStore } from '../../store/usePokemonStore';
import Modal from '../base/Modal';

const editingSelector =
  'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"]';

interface KeyboardShortcutsProps {
  onRandom: () => void;
  isPaletteOpen: boolean;
  onTogglePalette: () => void;
  appModalOpen: boolean;
}

const KeyboardShortcuts: React.FC<KeyboardShortcutsProps> = ({
  onRandom,
  isPaletteOpen,
  onTogglePalette,
  appModalOpen,
}) => {
  const { theme } = usePokemon();
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.isComposing || e.altKey) return;
      const paletteKey = e.ctrlKey !== e.metaKey && !e.shiftKey && e.key.toLowerCase() === 'k';
      if (!paletteKey && (e.ctrlKey || e.metaKey || (e.key !== '?' && !e.shiftKey))) return;

      // Account for lazy app modals before mount and locally managed dialogs.
      if (
        appModalOpen ||
        document.querySelector(
          'dialog[open], :is([role="dialog"], [role="alertdialog"]):not([aria-hidden="true"], [hidden])'
        )
      ) {
        // Keep the browser search shortcut from stealing dialog focus.
        if (paletteKey) {
          e.preventDefault();
          if (isPaletteOpen && !appModalOpen) onTogglePalette();
        }
        return;
      }
      if (
        (e.target instanceof Element && e.target.closest(editingSelector)) ||
        document.activeElement?.closest(editingSelector)
      ) {
        return;
      }

      if (paletteKey) {
        e.preventDefault();
        onTogglePalette();
      } else if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setShowHelp(true);
      } else if (e.shiftKey) {
        if (e.key.toLowerCase() === 't') {
          e.preventDefault();
          usePokemonStore.getState().toggleTheme();
        } else if (e.key.toLowerCase() === 's') {
          e.preventDefault();
          usePokemonStore.getState().toggleShiny();
        } else if (e.key.toLowerCase() === 'r') {
          e.preventDefault();
          onRandom();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onRandom, isPaletteOpen, onTogglePalette, appModalOpen]);

  if (!showHelp) return null;

  return (
    <Modal
      isOpen={showHelp}
      onClose={() => setShowHelp(false)}
      title="Keyboard Shortcuts"
      size="md"
    >
      <div className="space-y-3 text-slate-800 dark:text-white">
        <ShortcutRow shortcut="Ctrl + K" description="Open Command Palette" theme={theme} />
        <ShortcutRow shortcut="Shift + T" description="Toggle Dark/Light Theme" theme={theme} />
        <ShortcutRow shortcut="Shift + S" description="Toggle Shiny Mode" theme={theme} />
        <ShortcutRow shortcut="Shift + R" description="Open Random Pokemon" theme={theme} />
        <ShortcutRow shortcut="/" description="Focus Search Bar" theme={theme} />
        <ShortcutRow shortcut="Esc" description="Close Modals / Clear Selection" theme={theme} />
        <ShortcutRow shortcut="?" description="Show this Help Modal" theme={theme} />
      </div>

      <div
        className={`mt-6 text-xs text-center ${theme === 'dark' ? 'text-slate-500' : 'text-slate-400'}`}
      >
        Press <span className="font-mono font-bold bg-gray-500/20 px-1 rounded">Esc</span> to close
      </div>
    </Modal>
  );
};

const ShortcutRow: React.FC<{ shortcut: string; description: string; theme: string }> = ({
  shortcut,
  description,
  theme,
}) => (
  <div
    className={`flex items-center justify-between p-2 rounded-lg ${theme === 'dark' ? 'bg-white/5' : 'bg-slate-50'}`}
  >
    <span
      className={`font-mono text-sm font-bold px-2 py-1 rounded border ${theme === 'dark' ? 'bg-black/30 border-white/10 text-primary-300' : 'bg-white border-slate-200 text-primary-600'}`}
    >
      {shortcut}
    </span>
    <span className="text-sm font-medium opacity-90">{description}</span>
  </div>
);

export default KeyboardShortcuts;
