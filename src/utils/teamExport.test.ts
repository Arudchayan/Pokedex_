import { describe, expect, it, vi } from 'vitest';
import { compressTeam, decompressTeam } from './urlCompression';
import { importFromShowdown, exportToShowdown, validateShowdownSet } from './teamExport';
import { TeamMember, PokemonListItem } from '../types';

describe('teamExport', () => {
  const mockMasterList: PokemonListItem[] = [
    {
      id: 1,
      name: 'bulbasaur',
      imageUrl: 'bulbasaur.png',
      shinyImageUrl: 'bulbasaur-shiny.png',
      types: ['grass', 'poison'],
      flavorText: '',
      stats: [
        { name: 'hp', value: 45 },
        { name: 'attack', value: 49 },
        { name: 'defense', value: 49 },
        { name: 'special-attack', value: 65 },
        { name: 'special-defense', value: 65 },
        { name: 'speed', value: 45 },
      ],
      abilities: ['Overgrow', 'Chlorophyll'],
    },
    {
      id: 25,
      name: 'pikachu',
      imageUrl: 'pikachu.png',
      shinyImageUrl: 'pikachu-shiny.png',
      types: ['electric'],
      flavorText: '',
      stats: [
        { name: 'hp', value: 35 },
        { name: 'attack', value: 55 },
        { name: 'defense', value: 40 },
        { name: 'special-attack', value: 50 },
        { name: 'special-defense', value: 50 },
        { name: 'speed', value: 90 },
      ],
      abilities: ['Static', 'Lightning Rod'],
    },
    {
      id: 6,
      name: 'charizard',
      imageUrl: 'charizard.png',
      shinyImageUrl: 'charizard-shiny.png',
      types: ['fire', 'flying'],
      flavorText: '',
      stats: [],
      abilities: ['Blaze', 'Solar Power'],
    },
  ];

  describe('full-team Showdown validation', () => {
    it('round-trips a shared lowercase nature through guarded import without editing the team', () => {
      const link = compressTeam([{ ...mockMasterList[1], selectedNature: 'jolly' }]);
      const team = decompressTeam(link, mockMasterList);
      const text = exportToShowdown(team);
      expect(text).toContain('\nJolly Nature');
      expect(team[0].selectedNature).toBe('jolly');
      const report = vi.fn();
      expect(importFromShowdown(text, mockMasterList, report)).toMatchObject([
        { id: 25, selectedNature: 'Jolly' },
      ]);
      expect(report).not.toHaveBeenCalled();
    });

    it('accepts mixed-case nature names in existing Showdown text', () => {
      const report = vi.fn();
      const team = importFromShowdown('Pikachu\n  jOLly   Nature', mockMasterList, report);
      expect(report).not.toHaveBeenCalled();
      expect(team[0].selectedNature).toBe('Jolly');
    });

    it.each(['Legacy', 'constructor', 'Jolly extra'])(
      'keeps %s visible but rejects guarded import',
      (selectedNature) => {
        const text = exportToShowdown([{ ...mockMasterList[1], selectedNature }]);
        expect(text).toContain(`\n${selectedNature} Nature`);
        const report = vi.fn();
        expect(importFromShowdown(text, mockMasterList, report)).toEqual([]);
        expect(report).toHaveBeenCalledWith(expect.stringMatching(/valid nature/i));
      }
    );

    it.each(['-Legacy', '  - Tackle', 'Ability: Legacy', ' Shiny: Yes', 'EVs: 4 HP', 'IVs: 0 Atk'])(
      'never turns the shared nature %s into a different Showdown field',
      (selectedNature) => {
        const link = compressTeam([{ ...mockMasterList[1], selectedNature }]);
        const team = decompressTeam(link, mockMasterList);
        const text = exportToShowdown(team);
        expect(team[0].selectedNature).toBe(selectedNature);
        expect(text).toBe(`Pikachu\nUnrecognized nature: ${selectedNature}`);
        const report = vi.fn();
        expect(importFromShowdown(text, mockMasterList, report)).toEqual([]);
        expect(report).toHaveBeenCalledWith(expect.stringMatching(/valid nature/i));
        const [member] = importFromShowdown(text, mockMasterList);
        expect(member.selectedMoves).toEqual([]);
        expect(member.selectedAbility).toBeUndefined();
        expect(member.isShiny).toBeFalsy();
        expect(member.evs).toEqual({});
        expect(member.ivs).toEqual({});
      }
    );

    it('keeps a malformed nature on one line and rejects the entire paste', () => {
      const selectedNature = 'Jolly\r\n- Surf\n\nBulbasaur';
      const text = exportToShowdown([mockMasterList[2], { ...mockMasterList[1], selectedNature }]);
      expect(text.split('\n')).toHaveLength(4);
      const report = vi.fn();
      expect(importFromShowdown(text, mockMasterList, report)).toEqual([]);
      expect(report).toHaveBeenCalledWith(expect.stringMatching(/set 2, line 2:.*valid nature/i));
    });

    it.each([
      'IVs: 32 Atk',
      'IVs: 0 Atk / 31 Atk',
      'EVs: 252 HP / 252 Atk / 12 Def',
      'EVs: 4 HP / 12xyz Spe',
      'EVs: 4 HP / 12 Other',
      'EVs: 4 HP extra',
      'Ability:',
      'Shiny: Maybe',
      'Bad Nature',
      '-',
      '- <Surf>',
    ])('flags discarded or malformed details: %s', (line) => {
      expect(validateShowdownSet(`Pikachu\n${line}`)).toMatch(/^line 2:/);
    });

    it('rejects extra items and leaves permissive imports unchanged', () => {
      expect(validateShowdownSet('Pikachu @ Berry @ Magnet')).toMatch(/one item/i);
      const text = 'Pikachu\nTera Type: Fire\nEVs: 999 Atk / 4 HP\n- Surf';
      expect(importFromShowdown(text, mockMasterList)[0]).toMatchObject({
        evs: { hp: 4 },
        selectedMoves: ['Surf'],
      });
    });
  });

  describe('importFromShowdown', () => {
    it('rejects the entire import with an explanation if a member has a fifth move', () => {
      const input = 'Bulbasaur\n- Tackle\n\nPikachu\n- Thunder\n- Surf\n- Volt Switch\n- Growl';
      expect(importFromShowdown(input, mockMasterList)[1].selectedMoves).toHaveLength(4);
      const errors: string[] = [];
      expect(
        importFromShowdown(`${input}\n- Quick Attack`, mockMasterList, (message) =>
          errors.push(message)
        )
      ).toEqual([]);
      expect(errors).toEqual([expect.stringMatching(/pikachu has more than four moves/i)]);
    });
    it('imports basic pokemon names', () => {
      const input = 'Pikachu\n\nBulbasaur';
      const result = importFromShowdown(input, mockMasterList);
      expect(result).toHaveLength(2);
      expect(result[0].name).toBe('pikachu');
      expect(result[1].name).toBe('bulbasaur');
    });

    it('imports pokemon with items and nicknames', () => {
      const input = 'Pikachu @ Light Ball\n\nSparky (Charizard) @ Charcoal\n\nBulbasaur (M)';
      const result = importFromShowdown(input, mockMasterList);
      expect(result).toHaveLength(3);
      expect(result[0].name).toBe('pikachu');
      expect(result[0].selectedItem).toBe('Light Ball');

      expect(result[1].name).toBe('charizard');
      expect(result[1].selectedItem).toBe('Charcoal');

      expect(result[2].name).toBe('bulbasaur');
    });

    it('imports full competitive sets', () => {
      const input = `
Charizard @ Life Orb
Ability: Solar Power
Shiny: Yes
EVs: 252 SpA / 4 SpD / 252 Spe
Timid Nature
IVs: 0 Atk
- Fire Blast
- Air Slash
- Solar Beam
- Focus Blast
        `.trim();

      expect(validateShowdownSet(input)).toBeUndefined();
      const result = importFromShowdown(input, mockMasterList);
      expect(result).toHaveLength(1);
      const char = result[0];

      expect(char.name).toBe('charizard');
      expect(char.selectedItem).toBe('Life Orb');
      expect(char.selectedAbility).toBe('Solar Power');
      expect(char.imageUrl).toContain('shiny'); // Should switch to shiny URL
      expect(char.isShiny).toBe(true);
      expect(char.selectedNature).toBe('Timid');

      expect(char.evs).toEqual({
        'special-attack': 252,
        'special-defense': 4,
        speed: 252,
      });

      expect(char.ivs).toEqual({
        attack: 0,
      });

      expect(char.selectedMoves).toEqual(['Fire Blast', 'Air Slash', 'Solar Beam', 'Focus Blast']);
    });
  });

  describe('exportToShowdown', () => {
    it('exports full competitive set', () => {
      const team: TeamMember[] = [
        {
          ...mockMasterList[2], // Charizard
          selectedItem: 'Life Orb',
          selectedAbility: 'Solar Power',
          isShiny: true,
          selectedNature: 'Timid',
          evs: {
            'special-attack': 252,
            'special-defense': 4,
            speed: 252,
          },
          ivs: {
            attack: 0,
          },
          selectedMoves: ['Fire Blast', 'Air Slash', 'Solar Beam', 'Focus Blast'],
        },
      ];

      const result = exportToShowdown(team);

      expect(result).toContain('Charizard @ Life Orb');
      expect(result).toContain('Ability: Solar Power');
      expect(result).toContain('Shiny: Yes');
      expect(result).toContain('Timid Nature');
      expect(result).toContain('EVs: 252 SpA / 4 SpD / 252 Spe');
      expect(result).toContain('IVs: 0 Atk');
      expect(result).toContain('- Fire Blast');
    });

    it('does not export shiny for normal pokemon', () => {
      const team: TeamMember[] = [
        {
          ...mockMasterList[0], // Bulbasaur
          // Default isShiny: undefined/false
        },
      ];

      const result = exportToShowdown(team);
      expect(result).not.toContain('Shiny: Yes');
    });
  });
});
