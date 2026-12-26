import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchPokemonMoves } from '../../services/pokeapiService';
import { pokemonMovesQueryKey } from '../../services/pokemonMovesQuery';
import type { PokemonMove } from '../../types';
import TeamCoveragePanel from './TeamCoveragePanel';

vi.mock('../../services/pokeapiService', () => ({ fetchPokemonMoves: vi.fn() }));
const attack: PokemonMove = {
  name: 'thunder punch',
  type: 'electric',
  power: 75,
  accuracy: 100,
  pp: 15,
  level: 1,
  damageClass: 'physical',
  learnMethod: 'level up',
};
const member = {
  id: 25,
  name: 'pikachu',
  types: ['electric'],
  flavorText: '',
  imageUrl: '',
  shinyImageUrl: '',
};

function show(selectedMoves: string[], cached?: PokemonMove[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (cached) client.setQueryData(pokemonMovesQueryKey(member.id), cached);
  return render(
    <QueryClientProvider client={client}>
      <TeamCoveragePanel theme="dark" team={[{ ...member, selectedMoves }]} />
    </QueryClientProvider>
  );
}

describe('Team move coverage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });
  it('uses cached learnsets and counts each damaging selection once across game groups', () => {
    show(
      ['Thunder-Punch', 'Thunder Wave'],
      [
        attack,
        { ...attack, versionGroup: 'yellow' },
        { ...attack, name: 'thunder wave', damageClass: 'status', power: null },
      ]
    );
    expect(screen.getByText('water').parentElement).toHaveTextContent('x1');
    expect(screen.getByText('ground').parentElement).toHaveTextContent('x0');
    expect(fetchPokemonMoves).not.toHaveBeenCalled();
  });
  it('explains estimates and matches selected names to normalized learnset rows', () => {
    show(
      ['Freeze-Dry', 'Grass Knot', 'Low Kick'],
      [
        { ...attack, name: 'freeze dry', type: 'ice', damageClass: 'special', power: 70 },
        { ...attack, name: 'grass knot', type: 'grass', damageClass: 'special', power: null },
        { ...attack, name: 'low kick', type: 'fighting', power: null },
      ]
    );
    expect(screen.getByText(/each single type/)).toHaveTextContent(/Variable-power moves/);
    expect(screen.getByText('water').parentElement).toHaveTextContent('x2');
    expect(screen.getByText('rock').parentElement).toHaveTextContent('x2');
    expect(screen.getByText('steel').parentElement).toHaveTextContent('x1');
  });
  it('loads uncached moves before displaying counts', async () => {
    vi.mocked(fetchPokemonMoves).mockResolvedValue([attack]);
    show(['ThunderPunch']);
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    expect(screen.queryByText('x0')).toBeNull();
    expect((await screen.findByText('flying')).parentElement).toHaveTextContent('x1');
    expect(fetchPokemonMoves).toHaveBeenCalledWith(25);
  });
  it('does not show zeros for unknown selections or failed requests', async () => {
    vi.mocked(fetchPokemonMoves).mockRejectedValue(new Error('offline'));
    const { unmount } = show(['Thunder Punch']);
    expect(await screen.findByText(/Coverage unavailable/)).toBeVisible();
    expect(screen.queryByText('x0')).toBeNull();
    unmount();
    show(['unknown'], [attack]);
    expect(screen.getByRole('status')).toHaveTextContent('Coverage unavailable');
    expect(screen.queryByText('x0')).toBeNull();
  });
  it('skips requests for members with no moves', () => {
    show([]);
    expect(screen.getByRole('status')).toHaveTextContent('Choose moves');
    expect(fetchPokemonMoves).not.toHaveBeenCalled();
  });
});
