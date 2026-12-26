import { describe, it, expect } from 'vitest';
import { calculateDamage, calculateStat, BattleContext } from '../../utils/damageFormula';

describe('Damage Formula Logic', () => {
  // Garchomp (Level 50) Stats
  // Base: 108 HP, 130 Atk, 95 Def, 80 SpA, 85 SpD, 102 Spe
  const garchompBase = [
    { name: 'hp', value: 108 },
    { name: 'attack', value: 130 },
    { name: 'defense', value: 95 },
    { name: 'special-attack', value: 80 },
    { name: 'special-defense', value: 85 },
    { name: 'speed', value: 102 },
  ];

  // Tyranitar (Level 50) Stats
  // Base: 100 HP, 134 Atk, 110 Def, 95 SpA, 100 SpD, 61 Spe
  const tyranitarBase = [
    { name: 'hp', value: 100 },
    { name: 'attack', value: 134 },
    { name: 'defense', value: 110 },
    { name: 'special-attack', value: 95 },
    { name: 'special-defense', value: 100 },
    { name: 'speed', value: 61 },
  ];

  describe('calculateStat', () => {
    it('keeps Great Tusk’s neutral Speed at 210 at level 100', () => {
      expect(calculateStat('speed', 87, 31, 0, 100, 'Hardy')).toBe(210);
    });

    it('preserves exact HP totals and Shedinja’s fixed HP', () => {
      expect(calculateStat('hp', 87, 31, 0, 100, 'Hardy')).toBe(315);
      expect(calculateStat('hp', 1, 31, 252, 100, 'Hardy')).toBe(1);
    });

    it('calculates HP correctly (Garchomp Lvl 50, 31 IV, 0 EV)', () => {
      // Formula: floor(0.01 * (2 * 108 + 31 + 0) * 50) + 50 + 10
      // = floor(0.01 * 247 * 50) + 60
      // = floor(123.5) + 60 = 123 + 60 = 183
      const hp = calculateStat('hp', 108, 31, 0, 50, 'Hardy');
      expect(hp).toBe(183);
    });

    it('calculates Attack correctly (Garchomp Lvl 50, 31 IV, 252 EV, Jolly)', () => {
      // Formula: (floor(0.01 * (2 * 130 + 31 + 63) * 50) + 5) * 1.0 (Neutral nature for Attack)
      // = (floor(0.01 * 354 * 50) + 5)
      // = (177 + 5) = 182
      const atk = calculateStat('attack', 130, 31, 252, 50, 'Jolly');
      expect(atk).toBe(182);
    });

    it('calculates Speed correctly with Nature Boost (Garchomp Lvl 50, 31 IV, 252 EV, Jolly)', () => {
      // Base 102
      // Inner = floor(0.01 * (2 * 102 + 31 + 63) * 50) + 5
      // = floor(0.01 * 298 * 50) + 5
      // = 149 + 5 = 154
      // Nature (Jolly +Spe) = floor(154 * 1.1) = 169
      const spe = calculateStat('speed', 102, 31, 252, 50, 'Jolly');
      expect(spe).toBe(169);
    });
  });

  describe('calculateDamage', () => {
    it('allows Typhlosion to survive the lowest Earthquake roll at 175 HP', () => {
      const result = calculateDamage({
        attacker: {
          name: 'Garchomp',
          level: 50,
          types: ['dragon', 'ground'],
          stats: garchompBase,
          evs: {},
          ivs: { attack: 31 },
          nature: 'Hardy',
          item: 'None',
        },
        defender: {
          name: 'Typhlosion',
          level: 50,
          types: ['fire'],
          stats: [
            { name: 'hp', value: 78 },
            { name: 'defense', value: 78 },
          ],
          evs: { hp: 176 },
          ivs: { hp: 31, defense: 31 },
          nature: 'Hardy',
          item: 'None',
        },
        move: { name: 'Earthquake', power: 100, type: 'ground', damageClass: 'physical' },
      });

      // 69 base damage rolls down to 58 before STAB (87) and weakness (174).
      expect(result).toMatchObject({
        rolls: [174, 176, 180, 180, 182, 186, 186, 188, 192, 192, 194, 198, 198, 200, 204, 206],
        min: 174,
        max: 206,
        minPercent: 99.4,
        maxPercent: 117.7,
      });
    });

    it('calculates Earthquake Damage (Garchomp vs Tyranitar)', () => {
      // Garchomp (Atk 182) uses Earthquake (100 BP) vs Tyranitar (Def 130 - assuming 0 EV/IV neutral for simplicity, let's verify)

      // Tyranitar Def (Base 110, 31 IV, 0 EV, Neutral)
      // = floor(0.01 * (220 + 31) * 50) + 5 = floor(125.5) + 5 = 130
      const defStat = calculateStat('defense', 110, 31, 0, 50, 'Hardy');
      expect(defStat).toBe(130);

      // Attacker: Garchomp (182 Atk)
      // Defender: Tyranitar (130 Def)
      // Move: Earthquake (100 BP, Ground, Physical)
      // Modifiers:
      // STAB (Yes, 1.5)
      // Type (Ground vs Rock/Dark) -> Ground vs Rock = 2x, Ground vs Dark = 1x -> 2x

      // Base Damage Formula:
      // Lvl term = (2 * 50 / 5 + 2) = 22
      // Numerator = 22 * 100 * 182 / 130 = 3080
      // Term = floor(3080 / 50) + 2 = 61 + 2 = 63

      const ctx: BattleContext = {
        attacker: {
          name: 'Garchomp',
          level: 50,
          types: ['dragon', 'ground'],
          stats: garchompBase,
          evs: { attack: 252 },
          ivs: { attack: 31 },
          nature: 'Jolly', // +Spe, -SpA (Neutral Atk)
          item: 'None',
        },
        defender: {
          name: 'Tyranitar',
          level: 50,
          types: ['rock', 'dark'],
          stats: tyranitarBase,
          evs: { defense: 0, hp: 0 },
          ivs: { defense: 31, hp: 31 },
          nature: 'Hardy',
          item: 'None',
        },
        move: {
          name: 'Earthquake',
          power: 100,
          type: 'ground',
          damageClass: 'physical',
        },
      };

      const result = calculateDamage(ctx);

      // 63 base * 1.5 (STAB) -> 94 * 2 (Type) -> 188
      expect(result.max).toBe(188);
      expect(result.modifiers.typeEffectiveness).toBe(2);
      expect(result.modifiers.stab).toBe(true);
    });

    it('rounds Life Orb and Expert Belt after type effectiveness', () => {
      const ctx: BattleContext = {
        attacker: {
          name: 'Garchomp',
          level: 50,
          types: ['dragon', 'ground'],
          stats: garchompBase,
          evs: { attack: 252 },
          ivs: { attack: 31 },
          nature: 'Jolly',
          item: 'Life Orb', // 1.3x
        },
        defender: {
          name: 'Tyranitar',
          level: 50,
          types: ['rock', 'dark'],
          stats: tyranitarBase,
          evs: { defense: 0, hp: 0 },
          ivs: { defense: 31, hp: 31 },
          nature: 'Hardy',
          item: 'None',
        },
        move: {
          name: 'Earthquake',
          power: 100,
          type: 'ground',
          damageClass: 'physical',
        },
      };

      const result = calculateDamage(ctx);
      expect(result).toMatchObject({
        rolls: [205, 211, 211, 213, 218, 218, 221, 221, 226, 229, 229, 234, 237, 237, 242, 244],
        min: 205,
        max: 244,
      });
      expect(result.modifiers.item).toBeCloseTo(1.3);

      ctx.attacker.item = 'Expert Belt';
      expect(calculateDamage(ctx)).toMatchObject({
        rolls: [190, 194, 194, 197, 202, 202, 204, 204, 209, 211, 211, 216, 218, 218, 223, 226],
        min: 190,
        max: 226,
        modifiers: { item: 1.2 },
      });
    });
  });

  describe('Ability Logic', () => {
    const createPokemon = (
      name: string,
      types: string[],
      ability: string = 'None',
      stats: any = {}
    ) => ({
      name,
      level: 50,
      types,
      stats: [
        { name: 'hp', value: stats.hp || 100 },
        { name: 'attack', value: stats.atk || 100 },
        { name: 'defense', value: stats.def || 100 },
        { name: 'special-attack', value: stats.spa || 100 },
        { name: 'special-defense', value: stats.spd || 100 },
        { name: 'speed', value: stats.spe || 100 },
      ],
      evs: { hp: 0, attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
      ivs: {
        hp: 31,
        attack: 31,
        defense: 31,
        'special-attack': 31,
        'special-defense': 31,
        speed: 31,
      },
      nature: 'Hardy',
      item: 'None',
      ability,
      status: 'None',
    });

    const createMove = (
      name: string,
      type: string,
      power: number,
      damageClass: 'physical' | 'special' = 'physical'
    ) => ({
      name,
      power,
      type,
      damageClass,
    });

    it.each([
      { types: ['rock'], effectiveness: 0.5, damage: 1 },
      { types: ['rock', 'steel'], effectiveness: 0.25, damage: 1 },
      { types: ['ghost'], effectiveness: 0, damage: 0 },
    ])('handles weak hits at $effectiveness effectiveness', ({ types, effectiveness, damage }) => {
      const attacker = { ...createPokemon('attacker', ['water']), level: 1 };
      const defender = createPokemon('defender', types);
      const move = createMove('tackle', 'normal', 40);
      expect(calculateDamage({ attacker, defender, move })).toMatchObject({
        min: damage,
        max: damage,
        rolls: Array(16).fill(damage),
        modifiers: { typeEffectiveness: effectiveness },
      });
    });

    it.each(['ruination', 'comeuppance'])('returns no damage rolls for %s', (name) => {
      const attacker = createPokemon('attacker', ['dark']);
      const defender = createPokemon('defender', ['normal']);
      const move = createMove(name, 'dark', 1, name === 'ruination' ? 'special' : 'physical');
      expect(calculateDamage({ attacker, defender, move })).toMatchObject({
        min: 0,
        max: 0,
        rolls: [],
      });
    });

    it.each([
      ['levitate', 'ground'],
      ['flash-fire', 'fire'],
      ['lightning-rod', 'electric'],
      ['storm-drain', 'water'],
      ['sap-sipper', 'grass'],
    ])('recognizes PokeAPI immunity %s', (ability, type) => {
      const attacker = createPokemon('attacker', ['normal']);
      const defender = createPokemon('defender', ['normal'], ability);
      const move = createMove('move', type, 80);
      expect(calculateDamage({ attacker, defender, move }).max).toBe(0);
      expect(
        calculateDamage({ attacker, defender: { ...defender, ability: undefined }, move }).min
      ).toBeGreaterThan(0);
    });

    it('applies API ability and held-item slugs independently and together', () => {
      const attacker = createPokemon('azumarill', ['water', 'fairy'], 'huge-power', { atk: 50 });
      const defender = createPokemon('dummy', ['normal']);
      const move = createMove('tackle', 'normal', 40);
      const damage = (ability: string, item: string) =>
        calculateDamage({ attacker: { ...attacker, ability, item }, defender, move }).max;
      expect(damage('huge-power', 'none')).toBe(22);
      expect(damage('none', 'choice-band')).toBe(17);
      expect(damage('huge-power', 'choice-band')).toBe(32);
      expect(damage('huge-power', 'life-orb')).toBe(29);
    });

    it.each([
      ['physical', 'muscle-band'],
      ['special', 'wise-glasses'],
    ] as const)('chains Technician with the %s power item', (damageClass, item) => {
      const attacker = { ...createPokemon('attacker', ['water'], 'technician'), item };
      const defender = createPokemon('defender', ['normal']);
      const move = createMove('move', 'normal', 55, damageClass);
      // 55 becomes 91 power, giving 42 base damage with equal stats.
      expect(calculateDamage({ attacker, defender, move })).toMatchObject({
        min: 35,
        max: 42,
        modifiers: { item: 1.1 },
      });
    });

    it('combines Choice Band and Pure Power before rounding odd Attack', () => {
      const attacker = {
        ...createPokemon('attacker', ['water'], 'pure-power', { atk: 51 }),
        item: 'choice-band',
      };
      const defender = createPokemon('defender', ['normal']);
      const move = createMove('move', 'normal', 100);
      expect(calculateDamage({ attacker, defender, move }).max).toBe(80);
    });

    it('should double attack with Huge Power', () => {
      const attacker = createPokemon('Azumarill', ['water', 'fairy'], 'Huge Power', { atk: 50 });
      const defender = createPokemon('Dummy', ['normal'], 'None', { def: 100 });
      const move = createMove('Tackle', 'normal', 40);

      const ctxWith: BattleContext = { attacker, defender, move };
      const resultWith = calculateDamage(ctxWith);

      const attackerWithout = { ...attacker, ability: 'Thick Fat' };
      const ctxWithout: BattleContext = { attacker: attackerWithout, defender, move };
      const resultWithout = calculateDamage(ctxWithout);

      expect(resultWith.max).toBeGreaterThan(resultWithout.max * 1.8);
    });

    it('should apply Levitate immunity', () => {
      const attacker = createPokemon('Garchomp', ['dragon', 'ground'], 'None');
      const defender = createPokemon('Rotom', ['electric', 'ghost'], 'Levitate');
      const move = createMove('Earthquake', 'ground', 100);

      const ctx: BattleContext = { attacker, defender, move };
      const result = calculateDamage(ctx);

      expect(result.max).toBe(0);
      expect(result.modifiers.typeEffectiveness).toBe(0);
    });

    it('should apply Flash Fire immunity', () => {
      const attacker = createPokemon('Charizard', ['fire', 'flying'], 'None');
      const defender = createPokemon('Heatran', ['fire', 'steel'], 'Flash Fire');
      const move = createMove('Flamethrower', 'fire', 90, 'special');

      const ctx: BattleContext = { attacker, defender, move };
      const result = calculateDamage(ctx);

      expect(result.max).toBe(0);
      expect(result.modifiers.typeEffectiveness).toBe(0);
    });

    it('should apply Technician boost', () => {
      const attacker = createPokemon('Scizor', ['bug', 'steel'], 'Technician');
      const defender = createPokemon('Dummy', ['normal'], 'None');
      const move = createMove('Bullet Punch', 'steel', 40); // 40 <= 60

      const ctxWith: BattleContext = { attacker, defender, move };
      const resultWith = calculateDamage(ctxWith);

      const attackerWithout = { ...attacker, ability: 'Swarm' };
      const ctxWithout: BattleContext = { attacker: attackerWithout, defender, move };
      const resultWithout = calculateDamage(ctxWithout);

      expect(resultWith.max).toBeGreaterThan(resultWithout.max * 1.4);
    });

    it('should not apply Technician boost if power > 60', () => {
      const attacker = createPokemon('Scizor', ['bug', 'steel'], 'Technician');
      const defender = createPokemon('Dummy', ['normal'], 'None');
      const move = createMove('Iron Head', 'steel', 80); // > 60

      const ctxWith: BattleContext = { attacker, defender, move };
      const resultWith = calculateDamage(ctxWith);

      const attackerWithout = { ...attacker, ability: 'Swarm' };
      const ctxWithout: BattleContext = { attacker: attackerWithout, defender, move };
      const resultWithout = calculateDamage(ctxWithout);

      expect(resultWith.max).toBe(resultWithout.max);
    });

    it('should apply Wonder Guard immunity', () => {
      const attacker = createPokemon('Pikachu', ['electric'], 'None');
      const defender = createPokemon('Shedinja', ['bug', 'ghost'], 'Wonder Guard');
      const move = createMove('Thunderbolt', 'electric', 90, 'special');

      const ctx: BattleContext = { attacker, defender, move };
      const result = calculateDamage(ctx);

      expect(result.max).toBe(0);
    });

    it('should NOT apply Wonder Guard if Super Effective', () => {
      const attacker = createPokemon('Charizard', ['fire'], 'None');
      const defender = createPokemon('Shedinja', ['bug', 'ghost'], 'Wonder Guard');
      const move = createMove('Flamethrower', 'fire', 90, 'special');

      const ctx: BattleContext = { attacker, defender, move };
      const result = calculateDamage(ctx);

      expect(result.max).toBeGreaterThan(0);
    });

    it('should apply Tinted Lens', () => {
      const attacker = createPokemon('Venomoth', ['bug', 'poison'], 'Tinted Lens');
      const defender = createPokemon('Steelix', ['steel', 'ground'], 'None');
      const moveBug = createMove('Bug Buzz', 'bug', 90, 'special');

      const ctxWith: BattleContext = { attacker, defender, move: moveBug };
      const resultWith = calculateDamage(ctxWith);

      const attackerWithout = { ...attacker, ability: 'Shield Dust' };
      const ctxWithout: BattleContext = { attacker: attackerWithout, defender, move: moveBug };
      const resultWithout = calculateDamage(ctxWithout);

      expect(resultWith.max).toBeGreaterThan(resultWithout.max * 1.9);
      expect(resultWith.rolls).toEqual(resultWithout.rolls.map((damage) => damage * 2));
      attacker.item = 'Life Orb';
      expect(calculateDamage(ctxWith)).toMatchObject({
        rolls: [65, 68, 68, 70, 70, 70, 70, 70, 73, 73, 73, 75, 75, 78, 78, 78],
        min: 65,
        max: 78,
      });
    });
  });
});
