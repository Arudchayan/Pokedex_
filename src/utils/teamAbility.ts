// PokeAPI identifiers lose punctuation and some capitalization.
const labels = new Map([
  ['as-one-glastrier', 'As One (Glastrier)'],
  ['as-one-spectrier', 'As One (Spectrier)'],
  ['dragons-maw', "Dragon's Maw"],
  ['minds-eye', "Mind's Eye"],
  ['soul-heart', 'Soul-Heart'],
  ['well-baked-body', 'Well-Baked Body'],
  ['good-as-gold', 'Good as Gold'],
  ['power-of-alchemy', 'Power of Alchemy'],
  ['beads-of-ruin', 'Beads of Ruin'],
  ['sword-of-ruin', 'Sword of Ruin'],
  ['tablets-of-ruin', 'Tablets of Ruin'],
  ['vessel-of-ruin', 'Vessel of Ruin'],
  ['rks-system', 'RKS System'],
  ['zero-to-hero', 'Zero to Hero'],
  ['embody-aspect-teal-mask', 'Embody Aspect (Teal)'],
  ['embody-aspect-hearthflame-mask', 'Embody Aspect (Hearthflame)'],
  ['embody-aspect-wellspring-mask', 'Embody Aspect (Wellspring)'],
  ['embody-aspect-cornerstone-mask', 'Embody Aspect (Cornerstone)'],
]);

export function abilityLabel(slug: string) {
  return labels.get(slug) ?? slug.replace(/-/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

export function abilityKey(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/['’()]/g, '')
    .replace(/\s+/g, '-');
}

export function matchAbility(value: string, options: readonly string[]) {
  const key = abilityKey(value);
  return options.find((slug) => abilityKey(slug) === key || abilityKey(abilityLabel(slug)) === key);
}
