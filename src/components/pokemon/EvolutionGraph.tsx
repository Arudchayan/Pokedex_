import { type ReactNode } from 'react';
import type { Evolution, EvolutionMethod } from '../../types';
import './evolution.css';

interface EvolutionGraphProps {
  chain: Evolution[];
  currentId?: number;
  onSelectPokemon: (id: number) => void;
  onOpenItemDex?: (search?: string) => void;
}

type ItemAction = EvolutionGraphProps['onOpenItemDex'];

function Method({
  method,
  openItem,
  showGames,
}: {
  method: EvolutionMethod;
  openItem: ItemAction;
  showGames: boolean;
}) {
  function item(name: string) {
    const label = name === 'up grade' ? 'Up-Grade' : name === 'kings rock' ? 'King’s Rock' : name;
    return openItem ? (
      <button type="button" onClick={() => openItem(name)}>
        {label}
      </button>
    ) : (
      <span className="evolution-item">{label}</span>
    );
  }

  const parts: ReactNode[] = [];
  const trigger = method.trigger;
  if (method.minLevel) parts.push(`Lvl ${method.minLevel}`);
  if (trigger === 'trade') parts.push('Trade');
  else if (trigger === 'level up') {
    if (!method.minLevel) parts.push('Level up');
  } else if (trigger && trigger !== 'use item' && !trigger.startsWith('Then ')) {
    parts.push(trigger);
  }
  if (method.item) parts.push(<>Use {item(method.item)}</>);
  if (method.heldItem) parts.push(<>Hold {item(method.heldItem)}</>);
  if (method.minHappiness) parts.push('High friendship');
  if (method.knownMove) parts.push(`Knows ${method.knownMove}`);
  if (method.timeOfDay) parts.push(method.timeOfDay);
  if (method.location) parts.push(method.location);
  parts.push(...(method.conditions ?? []));
  if (trigger?.startsWith('Then ')) parts.push(trigger);
  if (!parts.length) parts.push('Method unavailable');
  return (
    <div className="evolution-method">
      {parts.map((part, i) => (
        <span key={i}>{part}</span>
      ))}
      {showGames && method.games?.length ? (
        <small>
          {method.games.length === 1 ? 'Example' : 'Examples'}: {method.games.join(', ')}
        </small>
      ) : null}
    </div>
  );
}

function Methods({ evo, openItem }: { evo: Evolution; openItem: ItemAction }) {
  const alternatives = evo.alternatives ?? [];
  return (
    <>
      <Method method={evo} openItem={openItem} showGames={alternatives.length > 0} />
      {alternatives.length === 1 && (
        <Method method={alternatives[0]} openItem={openItem} showGames />
      )}
      {alternatives.length > 1 && (
        <details>
          <summary>
            {alternatives.length} other methods or forms
            <span className="sr-only"> for {evo.name}</span>
          </summary>
          {alternatives.map((method, index) => (
            <Method key={index} method={method} openItem={openItem} showGames />
          ))}
        </details>
      )}
    </>
  );
}

export default function EvolutionGraph({
  chain,
  currentId,
  onSelectPokemon,
  onOpenItemDex,
}: EvolutionGraphProps) {
  if (!chain.length) return null;
  const ids = new Set(chain.map((entry) => entry.id));
  const children = new Map<number, Evolution[]>();
  const roots: Evolution[] = [];
  for (const entry of chain) {
    const parent = entry.evolvesFromId;
    if (!parent || !ids.has(parent)) roots.push(entry);
    else {
      const siblings = children.get(parent) ?? [];
      siblings.push(entry);
      children.set(parent, siblings);
    }
  }

  function branch(entry: Evolution): ReactNode {
    const next = children.get(entry.id);
    const current = entry.id === currentId;
    return (
      <li key={entry.id}>
        <div className="evolution-step">
          <button
            type="button"
            className="evolution-name"
            aria-current={current ? 'true' : undefined}
            disabled={current}
            onClick={() => onSelectPokemon(entry.id)}
          >
            <img alt="" width="52" height="52" src={entry.imageUrl} loading="lazy" />
            <span>{entry.name}</span>
            {current && (
              <>
                {' '}
                <small>Viewing</small>
              </>
            )}
          </button>
          {entry.evolvesFromId && <Methods evo={entry} openItem={onOpenItemDex} />}
        </div>
        {next && <ul aria-label={`Evolutions of ${entry.name}`}>{next.map(branch)}</ul>}
      </li>
    );
  }

  return (
    <div className="evolution">
      <ul aria-label="Evolution paths">{roots.map(branch)}</ul>
      <p>Methods vary by game and form. Check your version for additional requirements.</p>
    </div>
  );
}
