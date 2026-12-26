import React, { memo, useEffect, useRef, useState } from 'react';
import { PokemonListItem } from '../../types';
import { TYPE_COLORS_HEX } from '../../constants';
import { playPokemonCry, isAudioEnabled } from '../../services/soundService';
import { useIsVisible } from '../../hooks/useIntersectionObserver';
import type { SortOption } from '../../types/sorting';
import FieldLandscape from './FieldLandscape';
import { animatedSprite } from '../../utils/animatedSprite';
import './entries.css';

export interface PokemonCardProps {
  pokemon: PokemonListItem;
  onSelect: (id: number) => void;
  onAddToTeam?: (pokemon: PokemonListItem) => void;
  onRemoveFromTeam?: (id: number) => void;
  isInTeam?: boolean;
  teamIsFull?: boolean;
  isFavorite?: boolean;
  onToggleFavorite?: (id: number) => void;
  onAddToComparison?: (pokemon: PokemonListItem) => void;
  isInComparison?: boolean;
  comparisonIsFull?: boolean;
  theme: string;
  isShiny?: boolean;
  isCyberpunk?: boolean;
  row?: boolean;
  reducedData?: boolean;
  animated?: boolean;
  sortBy?: SortOption;
}

const statLabels: Record<string, string> = {
  hp: 'HP',
  attack: 'Atk',
  defense: 'Def',
  'special-attack': 'SpA',
  'special-defense': 'SpD',
  speed: 'Spe',
};

const PokemonCard: React.FC<PokemonCardProps> = ({
  pokemon,
  onSelect,
  onAddToTeam,
  onRemoveFromTeam,
  isInTeam,
  teamIsFull,
  isFavorite,
  onToggleFavorite,
  onAddToComparison,
  isInComparison,
  comparisonIsFull,
  theme,
  isShiny,
  isCyberpunk,
  row = false,
  reducedData = false,
  animated = false,
  sortBy = 'id',
}) => {
  const { id, name, types } = pokemon;
  const stat = statLabels[sortBy] && pokemon.stats?.find((item) => item.name === sortBy);
  const total =
    pokemon.stats?.length === 6 ? pokemon.stats.reduce((sum, s) => sum + s.value, 0) : null;
  const [hovered, setHovered] = useState(false);
  const [failedImage, setFailedImage] = useState<string>();
  const [failedSprite, setFailedSprite] = useState<string>();
  const [loadedStill, setLoadedStill] = useState<string>();
  const [inView, setInView] = useState(false);
  const imageRef = useRef<HTMLImageElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const nearViewport = useIsVisible(imageRef, { rootMargin: '160px 0px', freezeOnceVisible: true });
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(hoverTimer.current), [id, row]);
  const cancelHover = () => {
    clearTimeout(hoverTimer.current);
    setHovered(false);
  };
  const shiny = isShiny || (!row && hovered);
  const sprite = shiny ? pokemon.shinyImageUrl : pokemon.imageUrl;
  const base = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/';
  const file = `${shiny ? 'shiny/' : ''}${id}.png`;
  const compact = base + file;
  const official = `${base}other/official-artwork/${file}`;
  const thumbnail = `/sprites/pokemon/official-artwork/v1/${shiny ? 'shiny/' : ''}${id}.webp`;
  const artwork =
    sprite === compact || sprite === official ? (row || reducedData ? compact : thumbnail) : sprite;
  const fallback = artwork === compact ? official : compact;
  const still = artwork && artwork !== failedImage ? artwork : fallback;
  // Prime the offline thumbnail first. Only request larger GIFs once the
  // card is substantially visible, never for the virtualizer's overscan.
  const animate = animated && !row && !reducedData && artwork === thumbnail;
  useEffect(() => {
    const card = cardRef.current;
    if (!animate || !card || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        setInView(entries[entries.length - 1].intersectionRatio >= 0.5);
      },
      { threshold: 0.5 }
    );
    observer.observe(card);
    return () => {
      observer.disconnect();
      // The grid may scroll while paused. Wait for a fresh observation on resume.
      observer.takeRecords();
      setInView(false);
    };
  }, [animate]);
  const gif =
    animate && (inView || typeof IntersectionObserver === 'undefined') && loadedStill === still
      ? animatedSprite(id, Boolean(shiny))
      : undefined;
  const playing = gif && gif !== failedSprite;
  const src = playing ? gif : still;
  const teamLabel = isInTeam ? 'Remove from team' : teamIsFull ? 'Team full' : 'Add to team';
  const compareLabel = isInComparison
    ? 'In Comparison'
    : comparisonIsFull
      ? 'Comparison full'
      : 'Compare';

  return (
    <div
      ref={cardRef}
      className="dex-entry"
      data-theme={theme}
      onPointerEnter={({ pointerType, buttons }) => {
        if (
          (pointerType !== 'mouse' && pointerType !== 'pen') ||
          buttons !== 0 ||
          !window.matchMedia('(any-hover: hover)').matches
        )
          return;
        clearTimeout(hoverTimer.current);
        const audioEnabledOnEntry = isAudioEnabled();
        if (row && !audioEnabledOnEntry) return;
        hoverTimer.current = setTimeout(() => {
          if (!row) setHovered(true);
          if (audioEnabledOnEntry && isAudioEnabled()) playPokemonCry(id);
        }, 175);
      }}
      onPointerLeave={cancelHover}
      onPointerCancel={cancelHover}
    >
      <div
        className={`dex-sheet ${row ? 'dex-row' : 'dex-card'} ${isCyberpunk ? 'cyber-card cyber-card-glow' : ''}`}
        style={{ '--species': TYPE_COLORS_HEX[types[0]] || '#A8A878' } as React.CSSProperties}
      >
        <button
          type="button"
          className="dex-details"
          data-entry-details
          aria-label={`View details for ${name}`}
          onClick={() => onSelect(id)}
        />
        <div className="dex-art">
          {!row && !isCyberpunk && <FieldLandscape type={types[0]} id={id} />}
          <img
            ref={imageRef}
            src={nearViewport || typeof IntersectionObserver === 'undefined' ? src : undefined}
            className={playing ? 'dex-sprite' : undefined}
            onLoad={() => {
              if (!playing && still === thumbnail) setLoadedStill(still);
            }}
            onError={() => {
              if (playing) setFailedSprite(gif);
              else setFailedImage(artwork);
            }}
            alt={name}
            width={160}
            height={160}
            decoding="async"
            loading="lazy"
            draggable={false}
          />
        </div>
        <span className="dex-number">#{String(id).padStart(4, '0')}</span>
        <h3 title={name} className={isCyberpunk ? 'cyber-text-pink' : ''}>
          {name}
        </h3>
        <div className="dex-types">
          {types.map((type) => (
            <span
              key={type}
              style={{ '--badge': TYPE_COLORS_HEX[type] || '#888' } as React.CSSProperties}
            >
              {type}
            </span>
          ))}
          {!row && (stat || total !== null) && (
            <small
              className="dex-reading"
              data-ranked={Boolean(stat || sortBy === 'bst')}
              title={stat ? `Base ${stat.name}` : 'Base stat total'}
            >
              <span className="sr-only">{stat ? `Base ${stat.name}` : 'Base stat total'}: </span>
              <b aria-hidden="true">{stat ? statLabels[stat.name] : 'BST'}</b>{' '}
              {stat ? stat.value : total}
            </small>
          )}
        </div>
        {row && (
          <dl className="dex-stats">
            {pokemon.stats?.map(({ name: stat, value }) => (
              <div key={stat}>
                <dt title={stat}>{statLabels[stat] || stat}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
        <div
          draggable
          role="img"
          className="dex-grip"
          title="Drag to team"
          aria-label={`Drag ${name} to team`}
          onDragStart={(event) => {
            event.dataTransfer.setData('application/x-pokedex-pokemon', JSON.stringify(pokemon));
            event.dataTransfer.effectAllowed = 'copy';
          }}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 16 20"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          >
            <path d="M5 4h0m6 0h0M5 10h0m6 0h0M5 16h0m6 0h0" />
          </svg>
        </div>
        {onToggleFavorite && (
          <button
            type="button"
            className="dex-star"
            aria-pressed={!!isFavorite}
            title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            aria-label={isFavorite ? `Remove ${name} from favorites` : `Add ${name} to favorites`}
            onClick={() => onToggleFavorite(id)}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill={isFavorite ? '#ffc545' : 'none'}
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
            >
              <path d="m12 2 3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5 1.2-7-5-5 7-1z" />
            </svg>
          </button>
        )}
        {(onAddToTeam || onRemoveFromTeam || onAddToComparison) && (
          <div className="dex-actions">
            {(onAddToTeam || onRemoveFromTeam) && (
              <button
                type="button"
                title={teamLabel}
                aria-label={teamLabel}
                aria-pressed={!!isInTeam}
                disabled={isInTeam ? !onRemoveFromTeam : teamIsFull || !onAddToTeam}
                onClick={() => (isInTeam ? onRemoveFromTeam?.(id) : onAddToTeam?.(pokemon))}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <path d={isInTeam ? 'M5 12l5 5L20 7' : 'M5 12h14M12 5v14'} />
                </svg>
                <span>{isInTeam ? 'Remove' : teamIsFull ? 'Full' : 'Team'}</span>
              </button>
            )}
            {onAddToComparison && (
              <button
                type="button"
                title={compareLabel}
                aria-label={
                  isInComparison
                    ? `Added ${name} to comparison`
                    : comparisonIsFull
                      ? compareLabel
                      : `Compare ${name}`
                }
                disabled={isInComparison || comparisonIsFull}
                aria-pressed={!!isInComparison}
                onClick={() => onAddToComparison(pokemon)}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <path d={isInComparison ? 'M5 12l5 5L20 7' : 'M3 7h17l-4-4M21 17H4l4 4'} />
                </svg>
                <span>{isInComparison ? 'Added' : comparisonIsFull ? 'Full' : 'Compare'}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default memo(PokemonCard);
