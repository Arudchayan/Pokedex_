import { memo } from 'react';
import PokemonCard, { PokemonCardProps } from './PokemonCard';

const PokemonListRow = (props: PokemonCardProps) => <PokemonCard {...props} row />;

export default memo(PokemonListRow);
