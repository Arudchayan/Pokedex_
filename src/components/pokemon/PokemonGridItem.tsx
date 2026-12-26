import { memo } from 'react';
import PokemonCard, { PokemonCardProps } from './PokemonCard';

interface PokemonGridItemProps extends PokemonCardProps {
  canAddToComparison: boolean;
}

const PokemonGridItem = ({ canAddToComparison, ...props }: PokemonGridItemProps) => (
  <PokemonCard {...props} comparisonIsFull={!canAddToComparison} />
);

export default memo(PokemonGridItem);
