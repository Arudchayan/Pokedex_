import type { GetPokemonDetailsQuery } from '../graphql/generated';
import type { EvolutionMethod } from '../types';

type Chain = NonNullable<GetPokemonDetailsQuery['pokemonspecies'][number]['evolutionchain']>;
type Species = Chain['pokemonspecies'][number];
type Route = Species['pokemonevolutions'][number];

const words = (value: string) => value.replace(/-/g, ' ');
const title = (value: string) => words(value).replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
function gameName(name: string) {
  if (name === 'legends-arceus') return 'Legends: Arceus';
  if (name === 'legends-za') return 'Legends: Z-A';
  if (name === 'brilliant-diamond-shining-pearl') return 'Brilliant Diamond / Shining Pearl';
  if (name === 'omega-ruby-alpha-sapphire') return 'Omega Ruby / Alpha Sapphire';
  if (name === 'ultra-sun-ultra-moon') return 'Ultra Sun / Ultra Moon';
  return name.split('-').length === 2 ? title(name).replace(' ', ' / ') : title(name);
}

const specialTriggers: Record<string, string> = {
  'three-critical-hits': 'Land three critical hits in one battle',
  'three-defeated-bisharp': 'Defeat three wild Bisharp holding a Leader’s Crest, then level up',
  'meltan-candies': 'Use 400 Meltan Candy in Pokémon GO',
  'gimmighoul-coins': 'Level up with 999 Gimmighoul Coins',
  shed: 'Evolve Nincada with an empty party slot and a spare Poké Ball',
  'tower-of-darkness': 'Complete the Tower of Darkness',
  'tower-of-waters': 'Complete the Tower of Waters',
  'in-battle-level-up': 'Level up in battle',
};

// PokéAPI supplies postfix conditions as data. Only translate known spin patterns.
function spin(expression: string) {
  if (expression === 'SPIN_SEC 10 >=') return 'Spin either way for over 10 seconds';
  const match = /^SPIN_DIR ([01]) == SPIN_SEC 5 (<|>=) &&$/.exec(expression);
  if (!match) return 'Spin direction and duration depend on the form';
  return `Spin ${match[1] === '0' ? 'clockwise' : 'counterclockwise'} for ${match[2] === '<' ? 'under' : 'over'} 5 seconds`;
}

function conditions(route: Route) {
  const result: string[] = [];
  if (route.sourceForm) result.push(`From ${title(route.sourceForm.name)}`);
  if (route.targetForm) result.push(`Form: ${title(route.targetForm.name)}`);
  if (route.gender) result.push(title(route.gender.name));
  if (route.region) result.push(`In ${title(route.region.name)}`);
  if (route.min_beauty) result.push(`Beauty ${route.min_beauty}+`);
  if (route.min_affection) result.push(`Affection ${route.min_affection}+`);
  if (route.relative_physical_stats != null) {
    const relation = route.relative_physical_stats;
    result.push(`Attack ${relation === 0 ? '=' : relation > 0 ? '>' : '<'} Defense`);
  }
  if (route.partySpecies) result.push(`${title(route.partySpecies.name)} in party`);
  if (route.partyType) result.push(`${title(route.partyType.name)} type in party`);
  if (route.tradeWith) result.push(`Trade for ${title(route.tradeWith.name)}`);
  if (route.moveType) result.push(`Knows a ${title(route.moveType.name)}-type move`);
  if (route.needs_overworld_rain) result.push('Rain in the overworld');
  if (route.turn_upside_down) result.push('Turn the system upside down');
  if (route.needs_multiplayer) result.push('In a Union Circle');
  if (route.near_special_rock) result.push('Near the special rock');
  if (route.min_steps)
    result.push(`Walk ${route.min_steps.toLocaleString('en-US')} steps in Let’s Go mode`);
  if (route.min_damage_taken) {
    const recoil = route.evolutiontrigger?.name === 'recoil-damage';
    result.push(
      `Take ${route.min_damage_taken}+ ${recoil ? 'recoil ' : ''}damage without fainting`
    );
  }
  if (route.usedmove) {
    const style = route.evolutiontrigger?.name;
    const suffix =
      style === 'agile-style-move'
        ? ' in Agile Style'
        : style === 'strong-style-move'
          ? ' in Strong Style'
          : '';
    const count = route.min_move_count ? ` ${route.min_move_count} times` : '';
    result.push(`Use ${title(route.usedmove.name)}${count}${suffix}`);
  }
  if (route.percentage_chance) result.push(`Predetermined outcome (${route.percentage_chance}%)`);
  if (route.nature_bitmask) {
    if (route.targetForm?.name === 'toxtricity-amped')
      result.push(
        'Original nature: Hardy, Brave, Adamant, Naughty, Docile, Impish, Lax, Hasty, Jolly, Naive, Rash, Sassy or Quirky'
      );
    else if (route.targetForm?.name === 'toxtricity-low-key')
      result.push(
        'Original nature: Lonely, Bold, Relaxed, Timid, Serious, Modest, Mild, Quiet, Bashful, Calm, Gentle or Careful'
      );
    else result.push('Depends on nature');
  }
  return result;
}

function triggerFor(species: Species, route: Route, requirements: string[]) {
  const name = route.evolutiontrigger?.name;
  if (!name) return undefined;
  if (name === 'spin') return spin(route.condition_expression);
  if (name === 'level-up') {
    if (
      route.min_level ||
      route.min_happiness ||
      route.move ||
      route.location ||
      route.time_of_day ||
      route.heldItem ||
      requirements.length
    )
      return 'level up';
    return 'Special Condition';
  }
  if (name === 'use-move' && route.usedmove)
    return species.id === 979 ? 'Then level up' : undefined;
  if (route.usedmove || route.tradeWith) return undefined;
  if (name === 'recoil-damage') return 'Then level up or evolve in the party menu';
  if (name === 'take-damage')
    return route.location?.name === 'dusty-bowl'
      ? 'Walk under the stone arch'
      : 'Visit the evolution location';
  return specialTriggers[name] ?? words(name);
}

function exampleGame(route: Route) {
  const group = route.versiongroup?.name;
  if (!group || route.evolutiontrigger?.name === 'meltan-candies') return;
  // The upstream record predates Dusk Form's debut in the Ultra games.
  if (group === 'sun-moon' && route.targetForm?.name === 'lycanroc-dusk')
    return gameName('ultra-sun-ultra-moon');
  // BDSP has no obtainable Ice Stone. Keep the separate Route 217 example.
  if (group === 'brilliant-diamond-shining-pearl' && route.item?.name === 'ice-stone') return;
  return gameName(group);
}

export function evolutionMethods(species: Species): EvolutionMethod[] {
  if (!species.evolves_from_species_id) return [];
  const unique = new Map<string, EvolutionMethod>();
  for (const route of species.pokemonevolutions) {
    // An upstream BDSP row incorrectly pairs Feebas with a Meteorite.
    // Keep the separate Beauty and Prism Scale methods.
    if (species.id === 350 && route.heldItem?.name === 'meteorite') continue;
    const requirements = conditions(route);
    const method: EvolutionMethod = {
      trigger: triggerFor(species, route, requirements),
      minLevel: route.min_level ?? undefined,
      item: route.item ? words(route.item.name) : undefined,
      heldItem: route.heldItem ? words(route.heldItem.name) : undefined,
      knownMove: route.move ? title(route.move.name) : undefined,
      timeOfDay: route.time_of_day ? words(route.time_of_day) : undefined,
      minHappiness: route.min_happiness ?? undefined,
      location: route.location ? title(route.location.name) : undefined,
      conditions: requirements,
    };
    const key = JSON.stringify(method);
    const entry = unique.get(key) ?? method;
    // Version groups are examples of a method, not an exhaustive availability list.
    const game = exampleGame(route);
    if (game) {
      entry.games ??= [];
      if (!entry.games.includes(game)) entry.games.push(game);
    }
    unique.set(key, entry);
  }
  return [...unique.values()];
}
