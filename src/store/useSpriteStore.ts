import { create } from 'zustand';

const key = 'pokedex.animatedSprites';

function readPreference() {
  try {
    return localStorage.getItem(key) !== 'false';
  } catch {
    return true;
  }
}

export const useSpriteStore = create<{
  animated: boolean;
  setAnimated: (animated: boolean) => void;
}>((set) => ({
  animated: readPreference(),
  setAnimated: (animated) => {
    set({ animated });
    try {
      localStorage.setItem(key, String(animated));
    } catch {
      // The pause button still works for the current tab without storage.
    }
  },
}));
