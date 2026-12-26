import { useSyncExternalStore } from 'react';

type NetworkInformation = EventTarget & {
  readonly saveData?: boolean;
  readonly effectiveType?: string;
};

const connection = () => (navigator as Navigator & { connection?: NetworkInformation }).connection;
const preference = () => window.matchMedia?.('(prefers-reduced-data: reduce)');

function prefersReducedData() {
  const network = connection();
  return !!(
    network?.saveData ||
    ['slow-2g', '2g', '3g'].includes(network?.effectiveType ?? '') ||
    preference()?.matches
  );
}

function subscribe(update: () => void) {
  const network = connection();
  const media = preference();
  network?.addEventListener?.('change', update);
  media?.addEventListener?.('change', update);
  return () => {
    network?.removeEventListener?.('change', update);
    media?.removeEventListener?.('change', update);
  };
}

// Read before the first image request. One subscription serves the entire catalog.
export const useReducedData = () =>
  useSyncExternalStore(subscribe, prefersReducedData, () => false);
