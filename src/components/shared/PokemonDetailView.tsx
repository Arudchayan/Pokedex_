import React, { useState, useEffect, useMemo, useRef, useId } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PokemonForm, PokemonListItem, TeamMember } from '../../types';
import { regionalForm, resolveRegionalMember } from '../../utils/regionalForms';
import { fetchPokemonDetails, fetchPokemonMoves } from '../../services/pokeapiService';
import {
  pokemonDetailsQueryKey,
  POKEMON_DETAILS_STALE_TIME,
} from '../../services/pokemonDetailsQuery';
import { pokemonMovesQueryKey, POKEMON_MOVES_STALE_TIME } from '../../services/pokemonMovesQuery';
import Loader from './Loader';
import StatBar from '../charts/StatBar';
import FormSelector from '../pokemon/FormSelector';
import GameMechanics from './GameMechanics';
import EvolutionGraph from '../pokemon/EvolutionGraph';
import MoveRecommender from '../dex/MoveRecommender';
import DetailHeader from '../pokemon-detail/DetailHeader';
import DetailSection from '../pokemon-detail/DetailSection';
import InfoPill from '../pokemon-detail/InfoPill';
import MovesSection from '../pokemon-detail/MovesSection';
import TypeDefenseSection from '../pokemon-detail/TypeDefenseSection';
import EncountersTab from '../pokemon-detail/EncountersTab';
import { TYPE_COLORS_HEX } from '../../constants';
import { calculateTypeEffectiveness } from '../../domain/typeEffectiveness';
import { usePokemon } from '../../context/PokemonContext';
import '../pokemon/entries.css';

interface PokemonDetailViewProps {
  pokemonId: number;
  onClose: () => void;
  navigationLabel?: string;
  onNext?: () => void;
  onPrevious?: () => void;
  onSelect?: (id: number) => void;
  onAddToTeam?: (pokemon: PokemonListItem) => void;
  onRemoveFromTeam?: (id: number) => void;
  onOpenDamageCalc?: () => void;
  onOpenCatchCalc?: () => void;
  onOpenMoveDex?: (search?: string) => void;
  onOpenAbilityDex?: (search?: string) => void;
  onOpenItemDex?: (search?: string) => void;
  isInTeam?: boolean;
  teamIsFull?: boolean;
}

const PokemonDetailView: React.FC<PokemonDetailViewProps> = ({
  pokemonId,
  onClose,
  navigationLabel,
  onNext,
  onPrevious,
  onSelect,
  onAddToTeam,
  onRemoveFromTeam,
  onOpenDamageCalc,
  onOpenCatchCalc,
  onOpenMoveDex,
  onOpenAbilityDex,
  onOpenItemDex,
  isInTeam = false,
  teamIsFull = false,
}) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const focusedNavButton = useRef<HTMLButtonElement | null>(null);
  React.useLayoutEffect(() => {
    // Some browsers blur a newly disabled button before the layout effect runs.
    const button = focusedNavButton.current;
    if (
      button?.disabled &&
      (document.activeElement === button || document.activeElement === document.body)
    ) {
      button.parentElement
        ?.querySelector<HTMLButtonElement>('button:enabled')
        ?.focus({ preventScroll: true });
    }
  }, [onNext, onPrevious]);
  React.useLayoutEffect(() => {
    if (panelRef.current) panelRef.current.scrollTop = 0;
  }, [pokemonId]);
  const previousFocusRef = useRef<Element | null>(null);
  const { theme, isShiny: globalShiny, teamCustomizations } = usePokemon();
  const rosterFormId = teamCustomizations?.[pokemonId]?.formId;
  const [selectedForm, setSelectedForm] = useState<PokemonForm | null>(null);
  const [showShiny, setShowShiny] = useState(false);
  // Optimization: derived state instead of useState + useEffect
  // const [typeEffectiveness, setTypeEffectiveness] = useState<TypeEffectiveness>({});
  const [isMovesExpanded, setIsMovesExpanded] = useState(false);
  const [selectedGen, setSelectedGen] = useState<string | null>(null);

  const {
    data: pokemon,
    isLoading: loading,
    error: queryError,
  } = useQuery({
    queryKey: pokemonDetailsQueryKey(pokemonId),
    queryFn: () => fetchPokemonDetails(pokemonId),
    staleTime: POKEMON_DETAILS_STALE_TIME,
  });

  const movesPokemonId = selectedForm?.id ?? pokemonId;
  const {
    data: moves = [],
    isLoading: movesLoading,
    isFetching: movesFetching,
  } = useQuery({
    queryKey: pokemonMovesQueryKey(movesPokemonId),
    queryFn: () => fetchPokemonMoves(movesPokemonId),
    enabled: isMovesExpanded && !!pokemon,
    staleTime: POKEMON_MOVES_STALE_TIME,
  });

  const error = queryError
    ? 'Failed to fetch Pokemon details.'
    : pokemon === null && !loading
      ? 'Could not find details for this Pokemon.'
      : null;

  // Capture / restore focus when the detail dialog mounts
  useEffect(() => {
    previousFocusRef.current = document.activeElement;
    return () => {
      const el = previousFocusRef.current;
      if (el instanceof HTMLElement) {
        el.focus();
      }
    };
  }, []);

  // Keep keyboard handlers current without re-binding the trap / re-autofocusing
  const onCloseRef = useRef(onClose);
  const onNextRef = useRef(onNext);
  const onPreviousRef = useRef(onPrevious);
  onCloseRef.current = onClose;
  onNextRef.current = onNext;
  onPreviousRef.current = onPrevious;

  // Document-level Escape + arrow navigation; Tab focus trap; autofocus close once
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const isVisibleFocusable = (el: Element): el is HTMLElement => {
      if (!(el instanceof HTMLElement)) return false;
      if ('disabled' in el && Boolean((el as HTMLButtonElement).disabled)) return false;
      if (typeof el.checkVisibility === 'function') {
        return el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
      }
      return el.getClientRects().length > 0;
    };

    const getFocusable = () =>
      Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), summary, textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter(isVisibleFocusable);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      // A linked index or calculator owns Escape, Tab and arrows until it closes.
      const activeDialog = e.target instanceof Element ? e.target.closest('[role="dialog"]') : null;
      if (dialog.closest('[inert]') || (activeDialog && activeDialog !== dialog)) return;
      if (e.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (
          e.altKey ||
          e.metaKey ||
          e.ctrlKey ||
          e.shiftKey ||
          (e.target instanceof Element &&
            e.target.closest(
              'input,select,textarea,[contenteditable],[role="combobox"],[role="slider"],[role="tablist"]'
            ))
        )
          return;
        const navigate = e.key === 'ArrowLeft' ? onPreviousRef.current : onNextRef.current;
        if (!navigate) return;
        e.preventDefault();
        navigate();
        return;
      }
      if (e.key !== 'Tab') return;

      const focusableElements = getFocusable();
      if (focusableElements.length === 0) return;

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (e.shiftKey) {
        if (document.activeElement === firstElement) {
          e.preventDefault();
          lastElement.focus();
        }
      } else if (document.activeElement === lastElement) {
        e.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    const closeButton = dialog.querySelector<HTMLElement>('button[aria-label="Close"]');
    closeButton?.focus({ preventScroll: true });

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Sync document title with open Pokémon
  useEffect(() => {
    const catalogTitle = document.title;
    const label = selectedForm && !selectedForm.isDefault ? selectedForm.name : pokemon?.name;
    const name = label ? label.charAt(0).toUpperCase() + label.slice(1) : 'Pokémon details';
    document.title = `${name} · Pokédex`;
    return () => {
      document.title = catalogTitle;
    };
  }, [pokemon, selectedForm]);

  // Sync local shiny state with global shiny state when opening
  useEffect(() => {
    setShowShiny(globalShiny);
  }, [globalShiny, pokemonId]);

  useEffect(() => {
    if (pokemon) {
      const defaultForm = pokemon.forms.find((f) => f.isDefault) || pokemon.forms[0];
      setSelectedForm(pokemon.forms.find((form) => form.id === rosterFormId) ?? defaultForm);
      setIsMovesExpanded(false);
      setSelectedGen(null);
    }
  }, [pokemon, rosterFormId]);

  // Optimization: useMemo instead of useEffect to avoid double render
  const typeEffectiveness = useMemo(() => {
    if (selectedForm) {
      return calculateTypeEffectiveness(selectedForm.types);
    }
    return {};
  }, [selectedForm]);

  const { megaForm, defaultForm } = useMemo(() => {
    if (!pokemon) return { megaForm: null, defaultForm: null };
    const mega = pokemon.forms.find((f) => f.name.includes('-mega')) ?? null;
    const def = pokemon.forms.find((f) => f.isDefault) || pokemon.forms[0];
    return { megaForm: mega, defaultForm: def };
  }, [pokemon]);

  const isMegaEvolved = selectedForm?.name.includes('-mega') ?? false;

  const handleMegaToggle = () => {
    if (isMegaEvolved && defaultForm) {
      setSelectedForm(defaultForm);
    } else if (!isMegaEvolved && megaForm) {
      setSelectedForm(megaForm);
    }
  };

  const supported =
    selectedForm &&
    pokemon &&
    (selectedForm.isDefault ||
      regionalForm(pokemon.id, selectedForm.id)?.[2] === selectedForm.name);
  const teamRestriction = !supported
    ? 'This form is unavailable for teams.'
    : isInTeam && (rosterFormId ?? pokemon.id) !== selectedForm.id
      ? 'Another form is on your team. Remove it first.'
      : undefined;

  const handleAddToTeam = () => {
    if (!pokemon || !selectedForm || !onAddToTeam || teamRestriction) {
      return;
    }

    const listItem: TeamMember = {
      id: pokemon.id,
      ...(!selectedForm.isDefault && { formId: selectedForm.id, isShiny: showShiny }),
      name: pokemon.name,
      imageUrl: selectedForm.imageUrl,
      shinyImageUrl: selectedForm.shinyImageUrl,
      types: selectedForm.types,
      flavorText: pokemon.flavorText,
      stats: selectedForm.stats,
      abilities: selectedForm.abilities.map((a) => a.name),
    };

    onAddToTeam(resolveRegionalMember(listItem));
  };

  const handleRemoveFromTeam = () => {
    if (!pokemon || !onRemoveFromTeam) {
      return;
    }

    onRemoveFromTeam(pokemon.id);
  };

  const primaryTypeHex = selectedForm
    ? TYPE_COLORS_HEX[selectedForm.types[0]] || '#A8A878'
    : '#A8A878';

  const statTotal = useMemo(() => {
    return selectedForm?.stats.reduce((total, stat) => total + stat.value, 0) || 0;
  }, [selectedForm]);

  const renderGenderInfo = (rate: number) => {
    if (rate === -1) {
      return <span>Genderless</span>;
    }
    const femaleChance = (rate / 8) * 100;
    const maleChance = 100 - femaleChance;
    return (
      <div className="flex items-center">
        <span className="text-blue-400 font-bold text-sm">♂ {maleChance}%</span>
        <div className="w-full h-1.5 bg-pink-400/50 mx-2 rounded-full">
          <div
            className="h-full bg-blue-400 rounded-full"
            style={{ width: `${maleChance}%` }}
          ></div>
        </div>
        <span className="text-pink-400 font-bold text-sm">♀ {femaleChance}%</span>
      </div>
    );
  };

  const _currentPokemonData = selectedForm || pokemon;

  return (
    <div
      ref={dialogRef}
      className={`fixed inset-0 flex items-end sm:items-center justify-center z-[1050] sm:p-4 ${
        theme === 'dark' ? 'bg-black/70' : 'bg-slate-500/50'
      }`}
      onClick={onClose}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      {...(pokemon && selectedForm
        ? { 'aria-labelledby': titleId }
        : { 'aria-label': 'Pokemon details' })}
    >
      <div
        ref={panelRef}
        className={`w-full max-w-4xl overflow-y-auto relative shadow-2xl border rounded-t-[14px] sm:rounded-[14px] max-h-[95dvh] sm:max-h-[90dvh] ${
          theme === 'dark'
            ? 'bg-[#24292c] text-slate-100 border-white/20'
            : 'bg-[#fffdf9] text-slate-800 border-slate-200'
        }`}
        style={{
          backgroundColor: `var(--guide-panel, ${theme === 'dark' ? '#24292c' : '#fffdf9'})`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="dex-nav"
          role="group"
          aria-label={navigationLabel}
          onFocus={(event) => {
            if (event.target instanceof HTMLButtonElement) focusedNavButton.current = event.target;
          }}
          onBlur={(event) => {
            if (!(event.target instanceof HTMLButtonElement && event.target.disabled))
              focusedNavButton.current = null;
          }}
        >
          <button onClick={onPrevious} disabled={!onPrevious} aria-label="Previous Pokemon">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-12 w-12"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 19l-7-7 7-7"
              />
            </svg>
          </button>
          <button onClick={onNext} disabled={!onNext} aria-label="Next Pokemon">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-12 w-12"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
          <span className="ml-2 text-sm font-medium" aria-live="polite">
            {navigationLabel}
          </span>
          <button onClick={onClose} aria-label="Close">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-6 w-6 sm:h-8 sm:w-8"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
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
        {!error && (loading || !pokemon || !selectedForm) && (
          <div className="flex justify-center items-center h-96">
            <Loader size="h-16 w-16" />
          </div>
        )}
        {error && <div className="flex justify-center items-center h-96 text-red-400">{error}</div>}

        {pokemon && selectedForm && (
          <div>
            <DetailHeader
              theme={theme}
              pokemon={pokemon}
              selectedForm={selectedForm}
              primaryTypeHex={primaryTypeHex}
              showShiny={showShiny}
              onToggleShiny={() => setShowShiny((state) => !state)}
              onOpenDamageCalc={onOpenDamageCalc}
              onOpenCatchCalc={onOpenCatchCalc}
              onAddToTeam={onAddToTeam ? handleAddToTeam : undefined}
              onRemoveFromTeam={onRemoveFromTeam ? handleRemoveFromTeam : undefined}
              isInTeam={isInTeam}
              teamRestriction={teamRestriction}
              teamIsFull={teamIsFull}
              megaForm={megaForm}
              isMegaEvolved={isMegaEvolved}
              onMegaToggle={handleMegaToggle}
              selectedGen={selectedGen}
              onSelectGen={setSelectedGen}
              titleId={titleId}
            />

            <div className="p-4 sm:p-8">
              <div
                className={`grid grid-cols-1 lg:grid-cols-2 gap-8 ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}
              >
                <div className="flex flex-col gap-8">
                  <div
                    className={`flex justify-center items-center rounded-lg p-4 h-64 ${theme === 'dark' ? 'bg-black/10' : 'bg-slate-100'}`}
                  >
                    {(() => {
                      let currentImageUrl = showShiny
                        ? selectedForm.shinyImageUrl
                        : selectedForm.imageUrl;

                      // If a generation is selected and it exists in the data
                      if (
                        selectedForm.isDefault &&
                        selectedGen &&
                        pokemon.genSprites &&
                        pokemon.genSprites[selectedGen]
                      ) {
                        const genSpriteSet = pokemon.genSprites[selectedGen];
                        const genSprite =
                          showShiny && genSpriteSet.shiny
                            ? genSpriteSet.shiny
                            : genSpriteSet.default;
                        if (genSprite) {
                          currentImageUrl = genSprite;
                        }
                      }

                      return (
                        <img
                          src={currentImageUrl}
                          alt={selectedForm.name}
                          className="h-full object-contain drop-shadow-lg"
                          loading="lazy"
                        />
                      );
                    })()}
                  </div>
                  <p
                    className={`text-center italic p-4 rounded-lg ${theme === 'dark' ? 'text-slate-300 bg-black/10' : 'text-slate-600 bg-slate-100'}`}
                  >
                    "{pokemon.flavorText}"
                  </p>

                  <DetailSection title={`Base Stats (Total: ${statTotal})`} theme={theme}>
                    <div className="space-y-2">
                      {selectedForm.stats.map((stat) => (
                        <StatBar
                          key={stat.name}
                          name={stat.name}
                          value={stat.value}
                          theme={theme}
                        />
                      ))}
                    </div>
                  </DetailSection>

                  {pokemon.evolutionChain && pokemon.evolutionChain.length > 1 && (
                    <DetailSection title="Evolution Chain" theme={theme}>
                      <EvolutionGraph
                        chain={pokemon.evolutionChain}
                        currentId={pokemon.id}
                        onSelectPokemon={(id) => {
                          if (onSelect && id !== pokemon.id) {
                            // The old evolution button unmounts while the next profile loads.
                            dialogRef.current
                              ?.querySelector<HTMLButtonElement>('button[aria-label="Close"]')
                              ?.focus({ preventScroll: true });
                            onSelect(id);
                          }
                        }}
                        onOpenItemDex={onOpenItemDex}
                      />
                    </DetailSection>
                  )}
                </div>

                <div className="flex flex-col gap-6">
                  {pokemon.forms && pokemon.forms.length > 0 && (
                    <DetailSection title="Forms & Variants" theme={theme} defaultOpen={false}>
                      <FormSelector
                        forms={pokemon.forms}
                        selectedForm={selectedForm}
                        onSelectForm={setSelectedForm}
                        isShiny={showShiny}
                      />
                    </DetailSection>
                  )}

                  <DetailSection title="Pokédex Data" theme={theme}>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      <InfoPill
                        label="Height"
                        value={`${(selectedForm.height / 10).toFixed(1)} m`}
                        theme={theme}
                      />
                      <InfoPill
                        label="Weight"
                        value={`${(selectedForm.weight / 10).toFixed(1)} kg`}
                        theme={theme}
                      />
                      <InfoPill label="Color" value={pokemon.color} theme={theme} />
                      <InfoPill label="Shape" value={pokemon.shape} theme={theme} />
                      <InfoPill label="Habitat" value={pokemon.habitat} theme={theme} />
                      <InfoPill
                        label="Abilities"
                        value={
                          <div className="flex flex-wrap gap-1 justify-center">
                            {selectedForm.abilities.map((a, i) => (
                              <React.Fragment key={a.name}>
                                {i > 0 && ', '}
                                <button
                                  onClick={() => onOpenAbilityDex?.(a.name.replace(/-/g, ' '))}
                                  className={`hover:underline ${theme === 'dark' ? 'text-primary-300 hover:text-primary-200' : 'text-primary-600 hover:text-primary-500'}`}
                                >
                                  {a.name.replace(/-/g, ' ')}
                                </button>
                              </React.Fragment>
                            ))}
                          </div>
                        }
                        theme={theme}
                      />
                    </div>
                  </DetailSection>

                  <DetailSection title="Training" theme={theme} defaultOpen={false}>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      <InfoPill
                        label="Capture Rate"
                        value={`${pokemon.captureRate}`}
                        theme={theme}
                      />
                      <InfoPill
                        label="Base Happiness"
                        value={`${pokemon.baseHappiness}`}
                        theme={theme}
                      />
                      <InfoPill label="Growth Rate" value={pokemon.growthRate} theme={theme} />
                    </div>
                  </DetailSection>

                  <DetailSection title="Breeding" theme={theme} defaultOpen={false}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <InfoPill
                        label="Gender"
                        value={renderGenderInfo(pokemon.genderRate)}
                        theme={theme}
                      />
                      <InfoPill
                        label="Egg Groups"
                        value={pokemon.eggGroups.join(', ')}
                        theme={theme}
                      />
                    </div>
                  </DetailSection>

                  <TypeDefenseSection theme={theme} typeEffectiveness={typeEffectiveness} />

                  <DetailSection title="Encounter Locations" theme={theme}>
                    <EncountersTab pokemonId={pokemon.id} theme={theme} />
                  </DetailSection>

                  <DetailSection title="Battle Mechanics" theme={theme} defaultOpen={false}>
                    <GameMechanics pokemon={pokemon} />
                  </DetailSection>

                  {moves.length > 0 && (
                    <MoveRecommender
                      moves={moves}
                      stats={selectedForm.stats}
                      types={selectedForm.types}
                    />
                  )}
                </div>
              </div>

              <MovesSection
                theme={theme}
                moves={moves}
                isExpanded={isMovesExpanded}
                isLoading={isMovesExpanded && (movesLoading || movesFetching) && moves.length === 0}
                onToggle={() => setIsMovesExpanded((prev) => !prev)}
                onOpenMoveDex={onOpenMoveDex}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PokemonDetailView;
