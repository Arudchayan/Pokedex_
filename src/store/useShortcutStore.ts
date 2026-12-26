import { create } from 'zustand';

const storageKey = 'pokedex.characterShortcuts';

function loadEnabled() {
  try {
    return localStorage.getItem(storageKey) !== 'false';
  } catch {
    return true;
  }
}

interface ShortcutState {
  enabled: boolean;
  saveFailed: boolean;
  showHelp: boolean;
  openHelp: () => void;
  closeHelp: () => void;
  setEnabled: (enabled: boolean) => void;
}

export const useShortcutStore = create<ShortcutState>((set) => ({
  enabled: loadEnabled(),
  saveFailed: false,
  showHelp: false,
  openHelp: () => set({ showHelp: true }),
  closeHelp: () => set({ showHelp: false }),
  setEnabled: (enabled: boolean) => {
    try {
      localStorage.setItem(storageKey, String(enabled));
      set({ enabled, saveFailed: false });
    } catch {
      set({ enabled, saveFailed: true });
    }
  },
}));
