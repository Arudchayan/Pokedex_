import LZString from 'lz-string';
import { PokemonListItem, TeamMember } from '../types';
import { sanitizeString, MAX_DECOMPRESSED_LENGTH, MAX_COMPRESSED_LENGTH } from './securityUtils';
import { regionalForm, resolveRegionalMember } from './regionalForms';
import { env } from '../config/env';
import { hasSupportedCollections, isRosterList } from './rosterLimits';

interface CompressedTeamMember {
  id: number;
  f?: number;
  m?: string[]; // moves (names)
  a?: string; // ability
  n?: string; // nature
  i?: string; // item
  e?: number[]; // EVs [hp, atk, def, spa, spd, spe]
  v?: number[]; // IVs [hp, atk, def, spa, spd, spe] (only if not 31)
  s?: boolean; // shiny (derived from url check if possible, but better to flag explicitly)
}

const STAT_ORDER = ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed'];
const MAX_EV = 252;
const MAX_IV = 31;
const MIN_IV = 0;

export class TeamLinkSizeError extends Error {
  constructor() {
    super('Team too large for a link. Shorten move or item names, or export a backup.');
  }
}

export const compressTeam = (team: TeamMember[]): string => {
  if (!team || team.length === 0) return '';

  const simplifiedTeam: CompressedTeamMember[] = team.map((member) => {
    if (!hasSupportedCollections(member)) throw new Error('Unsupported roster data');
    const data: CompressedTeamMember = { id: member.id };
    if (member.formId !== undefined) {
      if (!regionalForm(member.id, member.formId)) throw new Error('Unsupported team form');
      data.f = member.formId;
    }

    if (member.selectedMoves && member.selectedMoves.length > 0) {
      data.m = member.selectedMoves;
    }

    if (member.selectedAbility) {
      data.a = member.selectedAbility;
    }

    if (member.selectedNature) {
      data.n = member.selectedNature;
    }

    if (member.selectedItem) {
      data.i = member.selectedItem;
    }

    // Compress EVs: only store if not 0
    // Stored as fixed array of 6 integers to save space compared to object keys
    if (member.evs) {
      const evValues = STAT_ORDER.map((stat) => {
        const raw = member.evs?.[stat];
        return typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 && raw <= MAX_EV
          ? Math.round(raw)
          : 0;
      });
      if (evValues.some((v) => v > 0)) {
        data.e = evValues;
      }
    }

    // Compress IVs: only store if not 31 (default)
    if (member.ivs) {
      const ivValues = STAT_ORDER.map((stat) => {
        const raw = member.ivs?.[stat];
        return typeof raw === 'number' && Number.isFinite(raw) && raw >= MIN_IV && raw <= MAX_IV
          ? Math.round(raw)
          : MAX_IV;
      });
      if (ivValues.some((v) => v !== 31)) {
        data.v = ivValues;
      }
    }

    // Check shiny status via URL
    if (
      member.isShiny ||
      (member.imageUrl && member.shinyImageUrl && member.imageUrl === member.shinyImageUrl)
    ) {
      data.s = true;
    }

    return data;
  });

  const jsonString = JSON.stringify(simplifiedTeam);
  if (jsonString.length > MAX_DECOMPRESSED_LENGTH) throw new TeamLinkSizeError();
  const compressed = LZString.compressToEncodedURIComponent(jsonString);
  if (compressed.length > MAX_COMPRESSED_LENGTH) throw new TeamLinkSizeError();
  return compressed;
};

export function teamShareUrl(team: TeamMember[]): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('team_data', compressTeam(team));
  return url.href;
}

export const decompressTeam = (compressed: string, masterList: PokemonListItem[]): TeamMember[] =>
  resolveCompressedTeam(compressed, masterList) ?? [];

/** Null means a catalog refresh could supply a missing species; [] rejects the payload. */
export const resolveCompressedTeam = (
  compressed: string,
  masterList: PokemonListItem[]
): TeamMember[] | null => {
  if (!compressed || !masterList) return [];

  // SECURITY: Limit compressed size to prevent DoS before decompression
  if (compressed.length > MAX_COMPRESSED_LENGTH) {
    console.warn('Compressed team data too large');
    return [];
  }

  try {
    const jsonString = LZString.decompressFromEncodedURIComponent(compressed);
    if (!jsonString) return [];

    // SECURITY: Limit decompressed size to prevent DoS (decompression bomb)
    if (jsonString.length > MAX_DECOMPRESSED_LENGTH) {
      console.warn('Decompressed team data too large');
      return [];
    }

    const simplifiedTeam: CompressedTeamMember[] = JSON.parse(jsonString);
    if (!Array.isArray(simplifiedTeam)) return [];

    if (simplifiedTeam.length > env.teamCapacity) {
      return [];
    }

    // Reject invalid identities even when a preceding species is still loading.
    const ids = new Set<number>();
    for (const data of simplifiedTeam) {
      if (!Number.isSafeInteger(data?.id) || data.id <= 0 || ids.has(data.id)) return [];
      if (data.f !== undefined && !regionalForm(data.id, data.f)) return [];
      if (data.m !== undefined && !isRosterList(data.m)) return [];
      ids.add(data.id);
    }
    const team: TeamMember[] = [];

    for (const data of simplifiedTeam) {
      const original = masterList.find((p) => p.id === data.id);
      // Never offer a partial roster when the species list is incomplete.
      if (!original) return null;
      if (!hasSupportedCollections(original)) return [];

      // Clone basic Pokemon data
      // SECURITY: Sanitize all string inputs to prevent XSS
      const member: TeamMember = {
        ...original,
        selectedMoves: data.m ? data.m.map((m) => sanitizeString(m)) : [],
        selectedAbility: sanitizeString(data.a),
        selectedNature: sanitizeString(data.n),
        selectedItem: sanitizeString(data.i),
        evs: {},
        ivs: {},
      };

      // Handle Shiny
      if (data.s === true) {
        member.isShiny = true;
        member.imageUrl = member.shinyImageUrl;
      }

      // Decompress EVs
      if (data.e && Array.isArray(data.e) && data.e.length === 6) {
        data.e.forEach((val, index) => {
          if (Number.isInteger(val) && val > 0 && val <= MAX_EV) {
            if (!member.evs) member.evs = {};
            member.evs[STAT_ORDER[index]] = val;
          }
        });
      }

      // Decompress IVs
      if (data.v && Array.isArray(data.v) && data.v.length === 6) {
        data.v.forEach((val, index) => {
          if (Number.isInteger(val) && val >= MIN_IV && val <= MAX_IV && val !== MAX_IV) {
            if (!member.ivs) member.ivs = {};
            member.ivs[STAT_ORDER[index]] = val;
          }
        });
      }

      team.push(
        data.f === undefined ? member : resolveRegionalMember({ ...member, formId: data.f })
      );
    }

    return team;
  } catch (e) {
    console.error('Failed to decompress team URL', e);
    return [];
  }
};
