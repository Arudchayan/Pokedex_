// src/utils/shinyOddsUtils.ts

export const GENERATIONS = {
  gen2: 'Generation 2 (GSC)',
  gen3: 'Generation 3 (RSE/FRLG)',
  gen4: 'Generation 4 (DPPt/HGSS)',
  gen5: 'Generation 5 (BW/B2W2)',
  gen6: 'Generation 6 (XY/ORAS)',
  gen7: 'Generation 7 (SM/USUM)',
  gen8: 'Generation 8 (SwSh)',
  gen9: 'Generation 9 (SV)',
};

export type GenerationKey = keyof typeof GENERATIONS;

/**
 * Sparkling Power levels available from Gen 9 sandwich meals.
 * Level 0 means the effect is not active.
 */
export const SPARKLING_POWER_LEVELS = [0, 1, 2, 3] as const;

export type SparklingPowerLevel = (typeof SPARKLING_POWER_LEVELS)[number];

/** Each Sparkling Power level adds one shiny roll to wild encounters. */
export const SPARKLING_POWER_ROLLS: Record<SparklingPowerLevel, number> = {
  0: 0,
  1: 1,
  2: 2,
  3: 3,
};

/**
 * The Shiny Charm was introduced in Generation V (Black 2/White 2).
 * It does not exist in Generations 2-4, so it must not affect their odds.
 */
const SHINY_CHARM_GENERATIONS: ReadonlySet<GenerationKey> = new Set<GenerationKey>([
  'gen5',
  'gen6',
  'gen7',
  'gen8',
  'gen9',
]);

export function isShinyCharmAvailable(gen: GenerationKey): boolean {
  return SHINY_CHARM_GENERATIONS.has(gen);
}

export interface ShinyMethod {
  id: string;
  name: string;
  odds: number;
  /** Gen 9 shiny rolls out of 4096 before modifiers. Defaults to the base roll. */
  rolls?: number;
  charmOdds?: number;
  note?: string;
}

// https://bulbapedia.bulbagarden.net/wiki/Shiny_Pok%C3%A9mon
const oneOrMore = (rolls: number) => 1 - (1 - 1 / 4096) ** rolls;

function rolledMethod(id: string, name: string, rolls: number, note?: string): ShinyMethod {
  return { id, name, odds: oneOrMore(rolls), charmOdds: oneOrMore(rolls + 2), note };
}

export const SHINY_METHODS: Record<GenerationKey, ShinyMethod[]> = {
  gen2: [
    {
      id: 'breeding',
      name: 'Breeding (Shiny Parent)',
      odds: 1 / 64,
      note: 'Best case with a Shiny Ditto. Other pairings depend on inherited stats and gender.',
    },
    { id: 'random', name: 'Random Encounters', odds: 1 / 8192 },
  ],
  gen3: [{ id: 'random', name: 'Random Encounters', odds: 1 / 8192 }],
  gen4: [
    { id: 'random', name: 'Random Encounters', odds: 1 / 8192 },
    { id: 'masuda', name: 'Masuda Method', odds: 5 / 8192 }, // ~1/1638
    {
      id: 'radar',
      name: 'Poké Radar (Chain of 40)',
      odds: 1 / 200,
      note: 'DPPt: chance per grass patch.',
    },
  ],
  gen5: [
    { id: 'random', name: 'Random Encounters', odds: 1 / 8192, charmOdds: 3 / 8192 },
    { id: 'masuda', name: 'Masuda Method', odds: 6 / 8192, charmOdds: 8 / 8192 },
  ],
  gen6: [
    rolledMethod('random', 'Random Encounters', 1),
    rolledMethod('masuda', 'Masuda Method', 6),
    {
      id: 'radar',
      name: 'Poké Radar (Chain of 40)',
      odds: 1 / 100,
      note: 'XY: chance of sparkling grass per patch.',
    },
    rolledMethod('chain_fishing', 'Chain Fishing (Chain of 20+)', 41),
    rolledMethod('friend_safari', 'Friend Safari', 5),
    {
      id: 'dexnav',
      name: 'DexNav (Search Level 999)',
      odds: 0.0016,
      charmOdds: 1 - (1 - 0.0016) ** 3,
      note: 'ORAS: approximate forced Shiny checks only. Excludes natural rolls, random bonuses and chain milestones.',
    },
  ],
  gen7: [
    rolledMethod('random', 'Random Encounters', 1),
    rolledMethod('masuda', 'Masuda Method', 6),
    rolledMethod('sos', 'SOS Battle (Chain of 31+)', 13),
    // https://bulbapedia.bulbagarden.net/wiki/Ultra_Space_Wilds
    {
      id: 'wormhole',
      name: 'Ultra Wormhole (Non-Legendary Max)',
      odds: 0.36,
      note: 'USUM: 3 rings, 5,000+ light-years, after catching all eligible Legendaries of that color. For Legendaries and Ultra Beasts, use Random Encounters.',
    },
  ],
  gen8: [
    rolledMethod(
      'random',
      'Random Encounters',
      1,
      'Ordinary encounters get no battle-count bonus, even after 500 battles.'
    ),
    rolledMethod('masuda', 'Masuda Method', 6),
    // https://bulbapedia.bulbagarden.net/wiki/Brilliant_Pok%C3%A9mon
    rolledMethod(
      'battle_count',
      'Brilliant Pokémon (500+ battles)',
      7,
      'Yellow aura only, after catching or defeating 500 of this species. Seven rolls, or nine with the Charm. Excludes the chance of finding the aura.'
    ),
    { id: 'dynamax_adventures', name: 'Dynamax Adventures', odds: 1 / 300, charmOdds: 1 / 100 },
  ],
  gen9: [
    { id: 'random', name: 'Random Encounters', odds: 1 / 4096, rolls: 1 },
    // Masuda eggs get six rolls; Sparkling Power only affects wild encounters.
    { id: 'masuda', name: 'Masuda Method', odds: 1 / 683, rolls: 6 },
    { id: 'outbreak', name: 'Mass Outbreak (60+ KOs)', odds: 1 / 1365, rolls: 3 },
  ],
};

/**
 * Resolve a method within a generation, falling back to the first method when
 * an unknown or removed id is supplied (for example a stale UI selection).
 */
export function resolveShinyMethod(gen: GenerationKey, methodId: string): ShinyMethod | undefined {
  const methods = SHINY_METHODS[gen];
  if (!methods) return undefined;
  return methods.find((m) => m.id === methodId) ?? methods[0];
}

export function calculateShinyOdds(
  gen: GenerationKey,
  methodId: string,
  hasCharm: boolean,
  sparklingPower: SparklingPowerLevel = 0 // Gen 9 only
): { odds: number; text: string } {
  const methods = SHINY_METHODS[gen];
  if (!methods) return { odds: 0, text: 'Unknown Generation' };

  const method = resolveShinyMethod(gen, methodId);
  if (!method) return { odds: 0, text: 'Unknown Method' };

  const id = method.id;
  const charmActive = hasCharm && isShinyCharmAvailable(gen);

  // --- Gen 9: rolls out of 4096 ---
  // Base 1 roll, the Shiny Charm adds 2, and Sparkling Power adds one roll
  // per level. Masuda eggs start at 6 rolls and ignore Sparkling Power
  // because it only applies to wild encounters.
  if (gen === 'gen9') {
    const methodRolls = method.rolls ?? 1;
    const sparklingRolls = id === 'masuda' ? 0 : SPARKLING_POWER_ROLLS[sparklingPower];
    const totalRolls = methodRolls + (charmActive ? 2 : 0) + sparklingRolls;
    const odds = totalRolls / 4096;
    return { odds, text: `1 in ${Math.round(1 / odds)}` };
  }

  const odds = charmActive ? (method.charmOdds ?? method.odds) : method.odds;
  if (id === 'wormhole') return { odds, text: `${odds * 100}%` };
  const denom = Math.round(1 / odds);
  return { odds, text: `1 in ${denom}` };
}
