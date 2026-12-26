import { PokemonListItem, TeamMember } from '../types';
import { matchNature } from './nature';
import { sanitizeString, MAX_INPUT_LENGTH } from './securityUtils';
import { regionalData } from './regionalData';
import { resolveRegionalMember } from './regionalForms';
import { abilityLabel, matchAbility } from './teamAbility';

// smogon/pokemon-showdown data/pokedex.ts omits the API's standard/breed suffixes.
// Battle-only transformations (including Zen Mode) aren't selectable team forms.
function showdownFormName(name: string) {
  return name
    .replace(/-(standard|breed)$/, '')
    .replace(/(^|-)[a-z]/g, (part) => part.toUpperCase());
}

// Mapping from API stat names to Showdown stat names
const STAT_NAME_MAP: Record<string, string> = {
  hp: 'HP',
  attack: 'Atk',
  defense: 'Def',
  'special-attack': 'SpA',
  'special-defense': 'SpD',
  speed: 'Spe',
};

// Mapping from Showdown stat names to API stat names (Reverse map)
const SHOWDOWN_STAT_MAP: Record<string, string> = {
  HP: 'hp',
  Atk: 'attack',
  Def: 'defense',
  SpA: 'special-attack',
  SpD: 'special-defense',
  Spe: 'speed',
};

const clampStatValue = (raw: string, min: number, max: number): number | null => {
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return null;
  if (parsed < min || parsed > max) return null;
  return parsed;
};

export const exportToShowdown = (team: TeamMember[]): string => {
  if (!team || team.length === 0) return '';

  return team
    .map((entry) => {
      const pokemon = resolveRegionalMember(entry);
      // Explicitly mark unresolved members instead of emitting a fake species name.
      if (pokemon.detailsUnavailable) {
        return `#${pokemon.id} (details unavailable)`;
      }

      // 1. Name & Item
      let header = pokemon.name.charAt(0).toUpperCase() + pokemon.name.slice(1);
      if (pokemon.formId) header = showdownFormName(pokemon.name);
      if (pokemon.selectedItem) {
        header += ` @ ${pokemon.selectedItem}`;
      }
      let exportText = header;

      // 2. Ability
      if (pokemon.selectedAbility) {
        const slug = matchAbility(pokemon.selectedAbility, pokemon.abilities ?? []);
        exportText += `\nAbility: ${slug ? abilityLabel(slug) : pokemon.selectedAbility}`;
      }

      // 3. Shiny
      const isShiny =
        pokemon.isShiny || (pokemon.shinyImageUrl && pokemon.imageUrl === pokemon.shinyImageUrl);
      if (isShiny) {
        exportText += `\nShiny: Yes`;
      }

      // 4. EVs
      if (pokemon.evs) {
        const evsParts: string[] = [];
        // Standard order: HP, Atk, Def, SpA, SpD, Spe
        const statOrder = ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed'];

        statOrder.forEach((statKey) => {
          const val = pokemon.evs?.[statKey];
          if (val && val > 0) {
            evsParts.push(`${val} ${STAT_NAME_MAP[statKey]}`);
          }
        });

        if (evsParts.length > 0) {
          exportText += `\nEVs: ${evsParts.join(' / ')}`;
        }
      }

      // 5. Nature
      if (pokemon.selectedNature) {
        const raw = pokemon.selectedNature;
        const nature = matchNature(raw);
        // A leading dash or field name would turn a legacy value into a move or ability.
        if (!nature && (raw.trimStart().startsWith('-') || /[:\r\n\u2028\u2029]/.test(raw))) {
          exportText += `\nUnrecognized nature: ${raw.replace(/[\r\n\u2028\u2029]+/g, ' ')}`;
        } else {
          exportText += `\n${nature ?? raw} Nature`;
        }
      }

      // 6. IVs
      if (pokemon.ivs) {
        const ivsParts: string[] = [];
        const statOrder = ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed'];
        let hasIVs = false;

        statOrder.forEach((statKey) => {
          const val = pokemon.ivs?.[statKey];
          // Showdown only lists IVs if they are NOT 31 (default)
          if (val !== undefined && val !== 31) {
            ivsParts.push(`${val} ${STAT_NAME_MAP[statKey]}`);
            hasIVs = true;
          }
        });

        if (hasIVs) {
          exportText += `\nIVs: ${ivsParts.join(' / ')}`;
        }
      }

      // 7. Moves
      if (pokemon.selectedMoves && pokemon.selectedMoves.length > 0) {
        pokemon.selectedMoves.forEach((move) => {
          if (move) {
            exportText += `\n- ${move}`;
          }
        });
      }

      return exportText;
    })
    .join('\n\n');
};

export const exportTeamToClipboard = async (team: TeamMember[]): Promise<boolean> => {
  try {
    const text = exportToShowdown(team);
    await navigator.clipboard.writeText(text);
    return true;
  } catch (err) {
    console.error('Failed to copy team: ', err);
    return false;
  }
};

// Pre-compute clean name map for O(1) lookup
const createPokemonMap = (masterList: PokemonListItem[]): Map<string, PokemonListItem> => {
  const map = new Map<string, PokemonListItem>();
  masterList.forEach((p) => {
    const cleanName = p.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    map.set(cleanName, p);
  });
  const byId = new Map(masterList.map((p) => [p.id, p]));
  for (const [id, formId, name] of regionalData) {
    const base = byId.get(id);
    if (base)
      map.set(
        showdownFormName(name).toLowerCase().replaceAll('-', ''),
        resolveRegionalMember({ ...base, formId })
      );
  }
  return map;
};

/** Check for details the permissive Showdown reader would drop during full-team replacement. */
export function validateShowdownSet(block: string): string | undefined {
  const seen = new Set<string>();
  for (const [index, raw] of block.split('\n').entries()) {
    const line = raw.trim();
    const location = `line ${index + 1}: `;
    if (sanitizeString(line) !== line) {
      return location + 'Remove unsupported characters from this line.';
    }
    if (index === 0) {
      const parts = line.split('@');
      if (parts.length > 2 || (parts.length === 2 && !parts[1].trim())) {
        return location + 'Use one item after @ or remove the @.';
      }
      continue;
    }
    if (line.startsWith('Unrecognized nature:')) {
      return location + 'Enter a valid nature, for example Timid Nature.';
    }
    if (line.startsWith('-')) {
      if (!line.slice(1).trim()) return location + 'Enter a move after the dash.';
      continue;
    }
    const field = line.includes(':') ? line.split(':', 1)[0] : 'Nature';
    if (seen.has(field)) return location + `Use only one ${field} line.`;
    seen.add(field);
    if (line.startsWith('Ability:')) {
      if (!line.slice(8).trim()) return location + 'Enter an ability name.';
    } else if (line.startsWith('Shiny:')) {
      if (!/^Shiny:\s*(yes|no)$/i.test(line)) return location + 'Use Shiny: Yes or Shiny: No.';
    } else if (line.startsWith('EVs:') || line.startsWith('IVs:')) {
      const max = field === 'EVs' ? 252 : 31;
      const stats = new Set<string>();
      let total = 0;
      for (const part of line.slice(4).split('/')) {
        const match = /^(\d+) ([A-Za-z]+)$/.exec(part.trim());
        if (
          !match ||
          !Object.hasOwn(SHOWDOWN_STAT_MAP, match[2]) ||
          Number(match[1]) > max ||
          stats.has(match[2])
        ) {
          return (
            location + `Invalid ${field}. Use 0–${max} per stat, each once (e.g. 4 HP / 0 Atk).`
          );
        }
        stats.add(match[2]);
        total += Number(match[1]);
      }
      if (field === 'EVs' && total > 510) return location + 'Reduce total EVs to 510 or less.';
    } else if (line.endsWith(' Nature')) {
      if (!matchNature(line.slice(0, -7))) {
        return location + 'Enter a valid nature, for example Timid Nature.';
      }
    } else {
      return (
        location +
        `Unsupported line "${line.slice(0, 48)}". Remove it or separate Pokemon with a blank line.`
      );
    }
  }
}

export const importFromShowdown = (
  text: string,
  masterList: PokemonListItem[],
  onError?: (message: string) => void
): TeamMember[] => {
  if (!text || !masterList) return [];

  // SECURITY: Truncate input to prevent DoS via massive strings
  // 50KB is enough for > 100 Pokemon in Showdown format
  const safeText = text.length > MAX_INPUT_LENGTH ? text.substring(0, MAX_INPUT_LENGTH) : text;

  // Normalize line endings
  const normalizedText = safeText.trim().replace(/\r\n?/g, '\n');

  // Split by double newline to separate Pokemon
  // But strictly, Showdown export uses double newlines between sets.
  const blocks = normalizedText.split(/\n\s*\n/);
  if (onError && (blocks.length > 6 || text.length > MAX_INPUT_LENGTH)) {
    onError('Import at most 6 complete sets within the input limit.');
    return [];
  }

  const foundTeam: TeamMember[] = [];
  const pokemonMap = createPokemonMap(masterList);

  let processedCount = 0;

  for (const block of blocks) {
    if (!block.trim()) continue;
    if (onError) {
      const error = validateShowdownSet(block);
      if (error) {
        onError(`Set ${processedCount + 1}, ${error}`);
        return [];
      }
    }
    if (processedCount >= 6) break; // Limit to 6 Pokemon usually, but let caller decide.
    // Safety limits: keep parsing bounded to prevent DoS.
    if (foundTeam.length >= 20) break; // Hard limit for safety

    const lines = block.split('\n');
    if (lines.length === 0) continue;

    // --- Parse Header (Name @ Item) ---
    const headerLine = lines[0].trim();
    let namePart = headerLine;
    let itemPart: string | undefined = undefined;

    if (headerLine.includes('@')) {
      const parts = headerLine.split('@');
      namePart = parts[0].trim();
      itemPart = parts[1].trim();
    }

    // Sanitize item if present
    if (itemPart) itemPart = sanitizeString(itemPart);

    // Handle Nicknames / Gender: "Nickname (Species) (M)"
    let speciesName = namePart;

    // ReDoS Prevention: Use a safer, non-greedy regex or string parsing
    // Old: /(.*)\s\((.*)\)/ which is greedy and potentially slow
    // New strategy: Check for " (Species)" or " (M)" at the end explicitly
    // Since names can have spaces, but parenthesis are usually at the end.

    // Simplest safe approach: LastIndexOf '('
    const lastParenIndex = namePart.lastIndexOf(' (');

    if (lastParenIndex > 0 && namePart.endsWith(')')) {
      const contentInsideParens = namePart.substring(lastParenIndex + 2, namePart.length - 1);
      const nameBeforeParens = namePart.substring(0, lastParenIndex);

      if (['M', 'F', 'm', 'f'].includes(contentInsideParens)) {
        // "Pikachu (M)" - nameBeforeParens is the species
        // But check if there's another level of nesting? "Sparky (Pikachu) (M)"
        // Showdown format: Nickname (Species) (Gender) @ Item
        // If we stripped @ Item, we have "Sparky (Pikachu) (M)"

        const secondParenIndex = nameBeforeParens.lastIndexOf(' (');
        if (secondParenIndex > 0 && nameBeforeParens.endsWith(')')) {
          // "Sparky (Pikachu)"
          const species = nameBeforeParens.substring(
            secondParenIndex + 2,
            nameBeforeParens.length - 1
          );
          speciesName = species;
        } else {
          // "Pikachu (M)"
          speciesName = nameBeforeParens;
        }
      } else {
        // "Sparky (Pikachu)" - content is species
        speciesName = contentInsideParens;
      }
    }

    // Clean up if we missed something (fallback)
    if (speciesName.endsWith('(M)') || speciesName.endsWith('(F)')) {
      speciesName = speciesName.substring(0, speciesName.length - 3).trim();
    }

    const basePokemon = findPokemonInMap(speciesName, pokemonMap);
    if (!basePokemon) {
      onError?.(`Set ${processedCount + 1}: species or form not recognized.`);
      return [];
    }
    if (onError && foundTeam.some((p) => p.id === basePokemon.id)) {
      onError('Remove duplicate species before importing. Each species can appear only once.');
      return [];
    }

    const member: TeamMember = {
      ...basePokemon,
      selectedItem: itemPart,
      selectedMoves: [],
      evs: {},
      ivs: {},
    };

    // --- Parse Body ---
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      if (line.startsWith('-')) {
        const moveName = sanitizeString(line.substring(1).trim());
        if (!moveName) continue;
        if (member.selectedMoves?.length === 4) {
          onError?.(
            `${basePokemon.name} has more than four moves. Remove extra moves before importing.`
          );
          return [];
        }
        member.selectedMoves?.push(moveName);
      } else if (line.startsWith('Ability:')) {
        member.selectedAbility = sanitizeString(line.substring(8).trim());
      } else if (line.startsWith('Shiny:')) {
        if (line.toLowerCase().includes('yes')) {
          member.imageUrl = member.shinyImageUrl;
          member.isShiny = true;
        }
      } else if (line.startsWith('EVs:')) {
        const evsText = line.substring(4).trim(); // "252 Atk / 4 SpD / 252 Spe"
        const parts = evsText.split('/');
        parts.forEach((part) => {
          const [valStr, statName] = part.trim().split(' ');
          const apiStat = SHOWDOWN_STAT_MAP[statName];
          const safeVal = clampStatValue(valStr, 0, 252);
          if (apiStat && safeVal !== null) {
            member.evs = member.evs || {};
            member.evs[apiStat] = safeVal;
          }
        });
      } else if (line.startsWith('IVs:')) {
        const ivsText = line.substring(4).trim();
        const parts = ivsText.split('/');
        parts.forEach((part) => {
          const [valStr, statName] = part.trim().split(' ');
          const apiStat = SHOWDOWN_STAT_MAP[statName];
          const safeVal = clampStatValue(valStr, 0, 31);
          if (apiStat && safeVal !== null) {
            member.ivs = member.ivs || {};
            member.ivs[apiStat] = safeVal;
          }
        });
      } else if (line.endsWith('Nature')) {
        // "Adamant Nature"
        const natureName = line.split(' ')[0];
        member.selectedNature = matchNature(natureName) ?? sanitizeString(natureName);
      }
    }

    foundTeam.push(member);
    processedCount++;
  }

  return foundTeam;
};

const findPokemonInMap = (
  name: string,
  map: Map<string, PokemonListItem>
): PokemonListItem | undefined => {
  // Try exact match first
  let p = map.get(name.toLowerCase().replace(/[^a-z0-9]/g, ''));
  if (p) return p;

  // Unknown name after normalization.
  return undefined;
};
