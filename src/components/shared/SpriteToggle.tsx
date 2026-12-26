import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import { useReducedData } from '../../hooks/useReducedData';
import { useSpriteStore } from '../../store/useSpriteStore';

export default function SpriteToggle() {
  const { animated, setAnimated } = useSpriteStore();
  const reducedMotion = usePrefersReducedMotion();
  const reducedData = useReducedData();
  if (reducedData || reducedMotion) return null;
  return (
    <button
      type="button"
      className="sprite-toggle"
      title={animated ? 'Pause card and profile GIFs' : 'Play card and profile GIFs'}
      aria-label="Animated Pokémon sprites (GIF)"
      aria-description="Controls card and profile GIFs. Turn off walkers separately in Pokémon Walkers."
      aria-pressed={animated}
      onClick={() => setAnimated(!animated)}
    >
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="currentColor">
        <path d={animated ? 'M4 3h4v14H4zm8 0h4v14h-4z' : 'M5 2v16l13-8z'} />
      </svg>
      <span>GIF</span>
    </button>
  );
}
