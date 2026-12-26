// These National Dex entries have both variants on Showdown but are missing
// from PokéAPI's numeric Showdown set. Use IDs to keep regional forms distinct.
const showdownNames: Readonly<Record<number, string>> = {
  990: 'irontreads',
  991: 'ironbundle',
  992: 'ironhands',
  993: 'ironjugulis',
  994: 'ironmoth',
  995: 'ironthorns',
  1006: 'ironvaliant',
  1008: 'miraidon',
  1010: 'ironleaves',
  1017: 'ogerpon',
  1022: 'ironboulder',
  1023: 'ironcrown',
  1024: 'terapagos',
  1025: 'pecharunt',
};

export function animatedSprite(id: number, shiny: boolean) {
  const name = showdownNames[id];
  if (name)
    return `https://play.pokemonshowdown.com/sprites/ani${shiny ? '-shiny' : ''}/${name}.gif`;
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/showdown/${shiny ? 'shiny/' : ''}${id}.gif`;
}
