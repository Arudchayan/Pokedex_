import { NATURES, TYPE_RELATIONS } from '../constants';
import { matchNature } from './nature';

export interface BattleStat {
  name: string;
  value: number; // Base Stat
}

export interface BattleContext {
  attacker: {
    name: string;
    level: number;
    types: string[];
    stats: BattleStat[]; // Base Stats
    evs: { [key: string]: number };
    ivs: { [key: string]: number };
    nature: string;
    item: string;
    ability?: string;
    status?: string;
  };
  defender: {
    name: string;
    level: number;
    types: string[];
    stats: BattleStat[]; // Base Stats
    evs: { [key: string]: number };
    ivs: { [key: string]: number };
    nature: string;
    item: string;
    ability?: string;
  };
  move: {
    name: string;
    power: number;
    type: string;
    damageClass: string; // 'physical' | 'special'
  };
}

export interface DamageResult {
  min: number;
  max: number;
  rolls: number[]; // Array of possible damage rolls (16 rolls typically)
  minPercent: number;
  maxPercent: number;
  modifiers: {
    typeEffectiveness: number;
    stab: boolean;
    crit: boolean;
    item: number;
    weather: number;
  };
}

// Gen 3+ Stat Formula
export const calculateStat = (
  statName: string,
  base: number,
  iv: number,
  ev: number,
  level: number,
  natureName: string
): number => {
  if (statName === 'hp' && base === 1) return 1; // Shedinja

  // Multiply before dividing so exact integers stay exact when floored.
  const scaled = Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100);
  if (statName === 'hp') return scaled + level + 10;

  let stat = scaled + 5;

  const nature = NATURES[matchNature(natureName) ?? 'Hardy'];
  if (nature) {
    if (nature.up === statName) stat = Math.floor(stat * 1.1);
    if (nature.down === statName) stat = Math.floor(stat * 0.9);
  }

  return stat;
};

// PokeAPI returns slugs; the item selector and older callers use display names.
const slug = (name = '') =>
  name
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-');

// PokéAPI uses power 1 for attacks like Ruination and Comeuppance.
export const hasListedPower = (power: number | null) => (power ?? 0) > 1;

// Modern modifiers use 4096 as 1x. Exact halves round down when applied to a value.
const applyModifier = (value: number, modifier: number) =>
  Math.floor((value * modifier + 2047) / 4096);

export const calculateDamage = (ctx: BattleContext): DamageResult => {
  const { attacker, defender, move } = ctx;
  const attackAbility = slug(attacker.ability);
  const defenseAbility = slug(defender.ability);
  const item = slug(attacker.item);

  if (!hasListedPower(move.power)) {
    return {
      min: 0,
      max: 0,
      rolls: [],
      minPercent: 0,
      maxPercent: 0,
      modifiers: { typeEffectiveness: 0, stab: false, crit: false, item: 1, weather: 1 },
    };
  }

  const isSpecial = move.damageClass === 'special';
  const attackStatName = isSpecial ? 'special-attack' : 'attack';
  const defenseStatName = isSpecial ? 'special-defense' : 'defense';

  // Calculate Attacker's Attack Stat
  const baseAttack = attacker.stats.find((s) => s.name === attackStatName)?.value || 0;
  let A = calculateStat(
    attackStatName,
    baseAttack,
    attacker.ivs[attackStatName] ?? 31,
    attacker.evs[attackStatName] ?? 0,
    attacker.level,
    attacker.nature
  );

  // Double before the Choice boost so an odd Attack is rounded only once.
  if (!isSpecial && (attackAbility === 'huge-power' || attackAbility === 'pure-power')) A *= 2;
  if (item === (isSpecial ? 'choice-specs' : 'choice-band')) A = Math.floor(A * 1.5);

  // Calculate Defender's Defense Stat
  const baseDefense = defender.stats.find((s) => s.name === defenseStatName)?.value || 0;
  const D = calculateStat(
    defenseStatName,
    baseDefense,
    defender.ivs[defenseStatName] ?? 31,
    defender.evs[defenseStatName] ?? 0,
    defender.level,
    defender.nature
  );

  // Apply Defender Item Modifiers to Stat (Eviolite - not implemented yet but placeholder logic)
  // if (defender.item === 'Eviolite' && ...) D = Math.floor(D * 1.5);

  const powerItem = item === (isSpecial ? 'wise-glasses' : 'muscle-band');
  const technician = attackAbility === 'technician' && move.power <= 60;
  // Chaining modifiers rounds halves up; applying the combined modifier rounds halves down.
  const powerMod = Math.round((powerItem ? 4505 : 4096) * (technician ? 1.5 : 1));
  const movePower = applyModifier(move.power, powerMod);

  // Calculate Base Damage
  // Damage = ((((2 * Level / 5 + 2) * Power * A / D) / 50) + 2) * Modifier
  const baseDamage =
    Math.floor(Math.floor((Math.floor((2 * attacker.level) / 5 + 2) * movePower * A) / D) / 50) + 2;

  const isStab = attacker.types.includes(move.type);

  let typeMult = 1;
  defender.types.forEach((defType) => {
    const mult = TYPE_RELATIONS[move.type]?.[defType];
    if (mult !== undefined) typeMult *= mult;
  });

  // Ability Immunities
  if (defenseAbility === 'levitate' && move.type === 'ground') typeMult = 0;
  if (defenseAbility === 'flash-fire' && move.type === 'fire') typeMult = 0;
  if (
    ['volt-absorb', 'motor-drive', 'lightning-rod'].includes(defenseAbility) &&
    move.type === 'electric'
  )
    typeMult = 0;
  if (['water-absorb', 'dry-skin', 'storm-drain'].includes(defenseAbility) && move.type === 'water')
    typeMult = 0;
  if (defenseAbility === 'sap-sipper' && move.type === 'grass') typeMult = 0;
  if (defenseAbility === 'wonder-guard' && typeMult <= 1) typeMult = 0;

  // Tinted Lens doubles the already rounded resisted hit, alongside final item modifiers.
  const lens = attackAbility === 'tinted-lens' && typeMult > 0 && typeMult < 1 ? 2 : 1;
  const lifeOrb = item === 'life-orb';
  const expertBelt = item === 'expert-belt' && typeMult > 1;
  const finalMod = lens * (lifeOrb ? 5324 : expertBelt ? 4915 : 4096);

  // Calculate Range (0.85, 0.86, ..., 1.00) -> 16 rolls
  const rolls: number[] = [];
  for (let i = 85; i <= 100; i++) {
    const randomDamage = Math.floor((baseDamage * i) / 100);
    const stabDamage = isStab ? Math.floor(randomDamage * 1.5) : randomDamage;
    const typedDamage = Math.floor(stabDamage * typeMult);
    rolls.push(typeMult === 0 ? 0 : Math.max(1, applyModifier(typedDamage, finalMod)));
  }

  const minDamage = rolls[0];
  const maxDamage = rolls[rolls.length - 1];

  // Calculate Defender HP
  const hpBase = defender.stats.find((s) => s.name === 'hp')?.value || 50;
  const defenderHP = calculateStat(
    'hp',
    hpBase,
    defender.ivs['hp'] ?? 31,
    defender.evs['hp'] ?? 0,
    defender.level,
    defender.nature
  );

  return {
    min: minDamage,
    max: maxDamage,
    rolls,
    minPercent: Number(((minDamage / defenderHP) * 100).toFixed(1)),
    maxPercent: Number(((maxDamage / defenderHP) * 100).toFixed(1)),
    modifiers: {
      typeEffectiveness: typeMult * lens,
      stab: isStab,
      crit: false,
      item: lifeOrb ? 1.3 : expertBelt ? 1.2 : powerItem ? 1.1 : 1,
      weather: 1,
    },
  };
};
