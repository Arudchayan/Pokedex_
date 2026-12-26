import { useQuery } from '@tanstack/react-query';
import { fetchMoveDex } from '../../services/pokeapiService';
import TypeBadge from '../charts/TypeBadge';
import ReferenceDex, { type DexProps } from './ReferenceDex';

export default function MoveDex(props: DexProps) {
  const query = useQuery({
    queryKey: ['moveDex'],
    queryFn: ({ signal }) => fetchMoveDex(signal),
    staleTime: 24 * 60 * 60 * 1000,
  });

  return (
    <ReferenceDex
      {...props}
      title="Move Dex"
      noun="moves"
      placeholder="Search moves by name or type..."
      query={query}
      fields={(move) => [move.nameLower, move.typeLower]}
    >
      {(moves) => (
        <table aria-label="Moves" className="w-full text-left text-sm tabular-nums">
          <thead className="sticky top-0">
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Type</th>
              <th scope="col">Class</th>
              <th scope="col">Power</th>
              <th scope="col" aria-label="Accuracy">
                Acc
              </th>
              <th scope="col">PP</th>
            </tr>
          </thead>
          <tbody>
            {moves.map((move) => (
              <tr key={move.name}>
                <th scope="row">{move.name.replace(/-/g, ' ')}</th>
                <td>
                  <TypeBadge type={move.type} />
                </td>
                <td className="capitalize">{move.damageClass}</td>
                <td>{move.power || '-'}</td>
                <td>{move.accuracy || '-'}</td>
                <td>{move.pp}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </ReferenceDex>
  );
}
