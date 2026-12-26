import { useQuery } from '@tanstack/react-query';
import { fetchAbilityDex } from '../../services/pokeapiService';
import ReferenceDex, { type DexProps } from './ReferenceDex';

export default function AbilityDex(props: DexProps) {
  const query = useQuery({
    queryKey: ['abilityDex'],
    queryFn: ({ signal }) => fetchAbilityDex(signal),
    staleTime: 24 * 60 * 60 * 1000,
  });

  return (
    <ReferenceDex
      {...props}
      title="Ability Dex"
      noun="abilities"
      query={query}
      fields={(ability) => [ability.name]}
    >
      {(abilities) => (
        <ul>
          {abilities.map((ability) => (
            <li
              key={ability.name}
              className="grid gap-1 sm:grid-cols-[minmax(10rem,25%)_1fr] sm:gap-6"
            >
              <h3>{ability.name.replace(/-/g, ' ')}</h3>
              <p>{ability.effect}</p>
            </li>
          ))}
        </ul>
      )}
    </ReferenceDex>
  );
}
