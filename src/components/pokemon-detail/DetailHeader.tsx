import React from 'react';
import { PokemonDetails, PokemonForm } from '../../types';
import TypeBadge from '../charts/TypeBadge';
import GenSpriteSelector from './GenSpriteSelector';
import { GENERATIONS } from '../../constants';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import { useReducedData } from '../../hooks/useReducedData';
import { useSpriteStore } from '../../store/useSpriteStore';
import { animatedSprite } from '../../utils/animatedSprite';
import SpriteToggle from '../shared/SpriteToggle';
import './species.css';

interface DetailHeaderProps {
  theme: string;
  pokemon: PokemonDetails;
  selectedForm: PokemonForm;
  primaryTypeHex: string;
  showShiny: boolean;
  onToggleShiny: () => void;
  onOpenDamageCalc?: () => void;
  onOpenCatchCalc?: () => void;
  onAddToTeam?: () => void;
  onRemoveFromTeam?: () => void;
  isInTeam: boolean;
  teamRestriction?: string;
  teamIsFull: boolean;
  megaForm: PokemonForm | null;
  isMegaEvolved: boolean;
  onMegaToggle: () => void;
  selectedGen: string | null;
  onSelectGen: (gen: string | null) => void;
  titleId?: string;
}

const DetailHeader: React.FC<DetailHeaderProps> = ({
  theme,
  pokemon,
  selectedForm,
  primaryTypeHex,
  showShiny,
  onToggleShiny,
  onOpenDamageCalc,
  onOpenCatchCalc,
  onAddToTeam,
  onRemoveFromTeam,
  isInTeam,
  teamRestriction,
  teamIsFull,
  megaForm,
  isMegaEvolved,
  onMegaToggle,
  selectedGen,
  onSelectGen,
  titleId,
}) => {
  const generation = Object.entries(GENERATIONS).find(
    ([, { range }]) => pokemon.id >= range[0] && pokemon.id <= range[1]
  )?.[0];
  const legacy =
    selectedForm.isDefault && selectedGen ? pokemon.genSprites?.[selectedGen] : undefined;
  const reducedData = useReducedData();
  const reducedMotion = usePrefersReducedMotion();
  const animated = useSpriteStore((s) => s.animated);
  const [failedSprite, setFailedSprite] = React.useState<string>();
  const gif =
    !legacy && !reducedData && !reducedMotion && animated
      ? animatedSprite(selectedForm.id, showShiny)
      : undefined;
  const playing = gif && gif !== failedSprite;
  const still =
    (showShiny && legacy?.shiny) ||
    legacy?.default ||
    (showShiny ? selectedForm.shinyImageUrl : selectedForm.imageUrl);

  return (
    <header
      className="species-header"
      style={{ '--specimen': primaryTypeHex } as React.CSSProperties}
    >
      <div className="species-identity">
        <p className="species-number">
          #{String(pokemon.id).padStart(4, '0')} {generation && <span>{generation}</span>}
        </p>
        <h2 id={titleId}>{selectedForm.isDefault ? pokemon.name : selectedForm.name}</h2>
        <p className="species-genus">{pokemon.genus}</p>
        <div className="species-types">
          {selectedForm.types.map((type) => (
            <TypeBadge key={type} type={type} />
          ))}
        </div>
      </div>
      <figure className="species-plate">
        <svg aria-hidden="true" viewBox="0 0 320 320" fill="none" stroke="currentColor">
          <circle cx="160" cy="160" r="136" strokeDasharray="1 6.12" strokeWidth="8" />
          <circle cx="160" cy="160" r="124" />
          <circle cx="160" cy="160" r="106" strokeDasharray="3 5" />
          <path
            d="M160 8v24m0 256v24M8 160h24m256 0h24M50 50l18 18m184 184 18 18M50 270l18-18m184-184 18-18"
            strokeWidth="2"
          />
        </svg>
        <img
          src={playing ? gif : still}
          alt={selectedForm.name}
          className={legacy || playing ? 'species-sprite' : undefined}
          onError={() => {
            if (playing) setFailedSprite(gif);
          }}
        />
        {!legacy && <SpriteToggle />}
      </figure>
      <div className="species-notes">
        {pokemon.flavorText && <p className="species-description">{pokemon.flavorText}</p>}
        <div className="species-actions">
          <button
            onClick={onToggleShiny}
            title="Toggle shiny"
            aria-label="Toggle shiny"
            aria-pressed={showShiny}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-6 w-6"
              fill="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                fillRule="evenodd"
                d="M9 4.5a.75.75 0 01.721.544l.813 2.846a3.75 3.75 0 002.576 2.576l2.846.813a.75.75 0 010 1.442l-2.846.813a3.75 3.75 0 00-2.576 2.576l-.813 2.846a.75.75 0 01-1.442 0l-.813-2.846a3.75 3.75 0 00-2.576-2.576l-2.846-.813a.75.75 0 010-1.442l2.846-.813a3.75 3.75 0 002.576-2.576l.813-2.846A.75.75 0 019 4.5zM18 1.5a.75.75 0 01.728.568l.258 1.036c.236.94.97 1.674 1.91 1.91l1.036.258a.75.75 0 010 1.456l-1.036.258c-.94.236-1.674.97-1.91 1.91l-.258 1.036a.75.75 0 01-1.456 0l-.258-1.036a2.625 2.625 0 00-1.91-1.91l-1.036-.258a.75.75 0 010-1.456l1.036-.258a2.625 2.625 0 001.91-1.91l.258-1.036A.75.75 0 0118 1.5zM16.5 15a.75.75 0 01.712.513l.394 1.183c.15.447.5.799.948.948l1.183.395a.75.75 0 010 1.422l-1.183.395c-.447.15-.799.5-.948.948l-.395 1.183a.75.75 0 01-1.422 0l-.395-1.183a1.5 1.5 0 00-.948-.948l-1.183-.395a.75.75 0 010-1.422l1.183-.395c.447-.15.799-.5.948-.948l.395-1.183A.75.75 0 0116.5 15z"
                clipRule="evenodd"
              />
            </svg>
          </button>
          {onOpenDamageCalc && (
            <button
              onClick={onOpenDamageCalc}
              title="Open Damage Calculator"
              aria-label="Open Damage Calculator"
            >
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z"
                />
              </svg>
            </button>
          )}
          {onOpenCatchCalc && (
            <button
              onClick={onOpenCatchCalc}
              title="Open Catch Rate Calculator"
              aria-label="Open Catch Rate Calculator"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-6 h-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9"
                />
              </svg>
            </button>
          )}
          {(onAddToTeam || onRemoveFromTeam) && (
            <button
              onClick={isInTeam ? onRemoveFromTeam : onAddToTeam}
              disabled={!!teamRestriction || (!isInTeam && teamIsFull)}
              className="species-team"
            >
              {teamRestriction ??
                (isInTeam ? 'Remove from team' : teamIsFull ? 'Team full' : 'Add to team')}
            </button>
          )}
          {megaForm && (
            <button onClick={onMegaToggle} aria-pressed={isMegaEvolved}>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-5 w-5"
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path d="M10 3a1 1 0 011 1v1.586l.707-.707a1 1 0 011.414 1.414l-.707.707H14a1 1 0 110 2h-1.586l.707.707a1 1 0 01-1.414 1.414l-.707-.707V15a1 1 0 11-2 0v-1.586l-.707.707a1 1 0 01-1.414-1.414l.707-.707H6a1 1 0 110 2h1.586l-.707-.707a1 1 0 011.414-1.414l.707.707V4a1 1 0 011-1z" />
              </svg>
              {isMegaEvolved ? 'Revert Form' : 'Mega Evolve'}
            </button>
          )}
        </div>
        {teamIsFull && !isInTeam && onAddToTeam && (
          <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-red-800 dark:text-red-200">
            Team is full. Remove a Pokemon before adding another.
          </p>
        )}
        {selectedForm.isDefault && pokemon.genSprites && (
          <GenSpriteSelector
            theme={theme}
            genSprites={pokemon.genSprites}
            selectedGen={selectedGen}
            onSelectGen={onSelectGen}
          />
        )}
      </div>
    </header>
  );
};

export default DetailHeader;
