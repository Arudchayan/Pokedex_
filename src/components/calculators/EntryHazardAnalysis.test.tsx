import { render, screen } from '@testing-library/react';
import { it, expect } from 'vitest';
import type { TeamMember } from '../../types';
import EntryHazardAnalysis from './EntryHazardAnalysis';

const member: TeamMember = {
  id: 36,
  name: 'Clefable',
  types: ['fairy'],
  abilities: ['cute-charm', 'magic-guard', 'unaware'],
  imageUrl: '',
  shinyImageUrl: '',
  flavorText: '',
  stats: [],
};
function effects(changes: Partial<TeamMember>) {
  render(<EntryHazardAnalysis theme="light" team={[{ ...member, ...changes }]} />);
  const row = screen.getByText(changes.name ?? member.name).closest('tr')!;
  return [...row.cells].slice(1).map((cell) => cell.textContent);
}

it.each([
  ['Wonder Guard', '', 'KO', 'KO'],
  ['Wonder Guard', 'Focus Sash', 'KO', 'KO'],
  ['Wonder Guard', 'Heavy-Duty Boots', 'Immune', 'Immune'],
  ['Wonder Guard', 'Air Balloon', 'KO', 'Immune'],
  ['Magic Guard', '', 'Immune', 'Immune'],
  ['Levitate', '', 'KO', 'Immune'],
  ['Levitate', 'Iron Ball', 'KO', 'KO'],
])(
  'Shedinja switching into Rock and Spikes with %s and %s',
  (selectedAbility, selectedItem, rock, spikes) => {
    const result = effects({
      id: 292,
      name: 'Shedinja',
      types: ['bug', 'ghost'],
      abilities: ['wonder-guard'],
      selectedAbility,
      selectedItem,
    });
    expect(result.slice(0, 2)).toEqual([rock, spikes]);
  }
);

it('uses one ability, defaulting to the first, instead of granting every possible immunity', () => {
  expect(effects({})).toEqual(['12.5%', 'Susceptible', 'Susceptible', '-1 Speed']);
});
it('distinguishes being poisoned from taking poison damage', () => {
  expect(effects({ selectedAbility: 'Magic Guard' })).toEqual([
    'Immune',
    'Immune',
    'Poisoned, no damage',
    '-1 Speed',
  ]);
});
it.each(['Heavy-Duty Boots', 'heavy-duty-boots', 'Heavy Duty Boots'])(
  'grounded Poison types remove Toxic Spikes with %s',
  (selectedItem) => {
    expect(effects({ selectedItem, types: ['poison', 'steel'] })).toEqual([
      'Immune',
      'Immune',
      'Absorbs',
      'Immune',
    ]);
  }
);
it.each(['Levitate', 'levitate'])('Iron Ball grounds a Poison type with %s', (selectedAbility) => {
  expect(effects({ types: ['poison'], selectedItem: 'Iron Ball', selectedAbility })).toEqual([
    '12.5%',
    'Susceptible',
    'Absorbs',
    '-1 Speed',
  ]);
});
it('an Air Balloon prevents Toxic Spikes absorption', () => {
  expect(effects({ types: ['poison'], selectedItem: 'air-balloon' })).toEqual([
    '12.5%',
    'Immune',
    'Immune',
    'Immune',
  ]);
});
it('Klutz prevents Boots from granting immunity', () => {
  expect(effects({ selectedAbility: 'Klutz', selectedItem: 'Heavy-Duty Boots' })).toEqual([
    '12.5%',
    'Susceptible',
    'Susceptible',
    '-1 Speed',
  ]);
});
it.each([
  ['Clear Body', '', 'Immune'],
  ['Full Metal Body', '', 'Immune'],
  ['White Smoke', '', 'Immune'],
  ['Contrary', '', '+1 Speed'],
  ['Simple', '', '-2 Speed'],
  ['Pressure', 'Clear Amulet', 'Immune'],
  ['Mirror Armor', 'Iron Ball', 'Immune'],
])('Sticky Web with %s and %s', (selectedAbility, selectedItem, expected) => {
  expect(effects({ selectedAbility, selectedItem })[3]).toBe(expected);
});
it.each(['Immunity', 'Pastel Veil', 'Comatose', 'Purifying Salt'])(
  '%s blocks poisoning',
  (selectedAbility) => {
    expect(effects({ selectedAbility })[2]).toBe('Immune');
  }
);
