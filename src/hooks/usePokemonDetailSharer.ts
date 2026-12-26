import { useEffect, useRef, useState } from 'react';
import { parsePokemonId } from '../utils/pokemonPath';

/**
 * Hydrate and sync Pokemon detail selection with `?pokemon=<id>`.
 * Preserves other query params (team, compare, etc.).
 */
export function usePokemonDetailSharer({
  selectedPokemonId,
  onSelect,
}: {
  selectedPokemonId: number | null;
  onSelect: (id: number) => void;
}) {
  const [ready, setReady] = useState(false);
  const hydratedFromUrlRef = useRef<number | null>(null);

  // Hydrate once from the URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = parsePokemonId(params.get('pokemon'));
    if (id != null) {
      hydratedFromUrlRef.current = id;
      onSelect(id);
    }
    setReady(true);
    // Intentionally run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only hydrate
  }, []);

  // Keep the URL in sync with selection
  useEffect(() => {
    if (!ready) return;

    const pendingHydrateId = hydratedFromUrlRef.current;

    // Wait for selection to catch up after URL hydrate — never wipe ?pokemon early
    if (pendingHydrateId != null) {
      if (selectedPokemonId == null) return;
      if (selectedPokemonId === pendingHydrateId) {
        hydratedFromUrlRef.current = null;
        return;
      }
      // User selected a different Pokémon before hydrate applied — clear pending
      hydratedFromUrlRef.current = null;
    }

    const url = new URL(window.location.href);
    const current = url.searchParams.get('pokemon');
    const next = selectedPokemonId != null ? String(selectedPokemonId) : null;

    if (current === next) return;

    if (next != null) {
      url.searchParams.set('pokemon', next);
    } else {
      url.searchParams.delete('pokemon');
    }

    window.history.replaceState(window.history.state, '', url);
  }, [selectedPokemonId, ready]);
}
