import { useQuery } from '@tanstack/react-query';
import { fetchItemDex } from '../../services/pokeapiService';
import ReferenceDex, { type DexProps } from './ReferenceDex';

const fallbackSprite =
  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png';

export default function ItemDex(props: DexProps) {
  const query = useQuery({
    queryKey: ['itemDex'],
    queryFn: ({ signal }) => fetchItemDex(signal),
    staleTime: 24 * 60 * 60 * 1000,
  });

  return (
    <ReferenceDex
      {...props}
      title="Item Dex"
      noun="items"
      placeholder="Search items by name or category..."
      query={query}
      fields={(item) => [item.name, item.category]}
    >
      {(items) => (
        <ul className="grid gap-x-6 md:grid-cols-2">
          {items.map((item) => (
            <li key={item.name} className="flex items-start gap-3">
              <img
                src={item.sprite}
                alt=""
                className="w-12 h-12 object-contain pixelated"
                onError={(event) => {
                  if (event.currentTarget.src !== fallbackSprite)
                    event.currentTarget.src = fallbackSprite;
                }}
              />
              <div>
                <h3>{item.name.replace(/-/g, ' ')}</h3>
                <div className="dex-category">{item.category.replace(/-/g, ' ')}</div>
                <p>{item.effect}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </ReferenceDex>
  );
}
