import type { TeamMember } from '../types';
import { regionalData } from './regionalData';

const stats = ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed'];
const art =
  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork';

// Keep the species as the roster key. Only the variety ID crosses trust boundaries.
export function regionalForm(id: number, formId: unknown) {
  return regionalData.find(([species, variety]) => species === id && variety === formId);
}

export function resolveRegionalMember(member: TeamMember): TeamMember {
  if (member.formId === undefined) return member;
  const row = regionalForm(member.id, member.formId);
  if (!row)
    return {
      ...member,
      name: `Unknown form #${member.id}`,
      detailsUnavailable: true,
      imageUrl: '',
    };
  const [, formId, name, types, values, abilities] = row;
  const shinyImageUrl = `${art}/shiny/${formId}.png`;
  return {
    ...member,
    name,
    nameLower: name,
    types: [...types],
    abilities: [...abilities],
    abilitiesLower: [...abilities],
    stats: stats.map((name, index) => ({ name, value: values[index] })),
    bst: values.reduce((sum, value) => sum + value, 0),
    imageUrl: member.isShiny ? shinyImageUrl : `${art}/${formId}.png`,
    shinyImageUrl,
  };
}

export function validFormIdentity(member: TeamMember) {
  if (member.formId !== undefined) {
    return regionalForm(member.id, member.formId)?.[2] === member.name;
  }
  return !/-(alola|galar|hisui|paldea)(-|$)/i.test(member.name);
}
