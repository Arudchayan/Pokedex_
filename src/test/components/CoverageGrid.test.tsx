import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, fireEvent } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import CoverageGrid from '../../components/charts/CoverageGrid';
import type { PokemonMove, TeamMember } from '../../types';
import { fetchPokemonMoves } from '../../services/pokeapiService';

vi.mock('../../services/pokeapiService', () => ({ fetchPokemonMoves: vi.fn() }));

const attack: PokemonMove = {
  name: 'scratch',
  type: 'normal',
  damageClass: 'physical',
  power: 40,
  accuracy: 100,
  pp: 35,
  level: 1,
  learnMethod: 'level up',
};
const moves = [
  attack,
  { ...attack, name: 'ember', type: 'fire', damageClass: 'special' },
  { ...attack, name: 'water-gun', type: 'water', damageClass: 'special' },
  { ...attack, name: 'thunder-wave', type: 'electric', damageClass: 'status', power: null },
  { ...attack, name: 'freeze-dry', type: 'ice', damageClass: 'special', power: 70 },
  { ...attack, name: 'grass-knot', type: 'grass', damageClass: 'special', power: null },
];

const member: TeamMember = {
  id: 4,
  name: 'charmander',
  types: ['fire'],
  imageUrl: '',
  shinyImageUrl: '',
  flavorText: '',
  stats: [],
  abilities: [],
};

function show(selectedMoves: string[], changes: Partial<TeamMember> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <CoverageGrid team={[{ ...member, ...changes, selectedMoves }]} theme="light" />
    </QueryClientProvider>
  );
}

const switchMode = () => fireEvent.click(screen.getByRole('button', { name: 'Offensive' }));

describe('CoverageGrid', () => {
  beforeEach(() => {
    vi.mocked(fetchPokemonMoves).mockReset().mockResolvedValue(moves);
  });
  it('renders all types and the member without fetching learnsets for defensive analysis', () => {
    show(['Ember']);
    expect(screen.getByText('Coverage Analysis')).toBeVisible();
    expect(screen.getByText('charmander')).toBeVisible();
    expect(screen.getAllByRole('rowheader')).toHaveLength(18);
    expect(fetchPokemonMoves).not.toHaveBeenCalled();
  });
  it.each([
    ['Scratch', 0],
    ['Ember', 4],
    ['Water Gun', 3],
    ['Thunder Wave', 0],
  ] as const)('checks %s against single types', async (name, count) => {
    show([name]);
    switchMode();
    expect(screen.getByRole('status')).toHaveTextContent(/Loading/);
    expect(await screen.findByRole('table', { name: 'Team Coverage' })).toBeVisible();
    expect(screen.queryAllByText('✓')).toHaveLength(count);
    expect(screen.queryByText('Type estimate')).toBeNull();
  });
  it('distinguishes selected moves from estimates on a mixed team', async () => {
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <CoverageGrid
          team={[
            { ...member, selectedMoves: ['Scratch'] },
            { ...member, id: 5, name: 'charmeleon' },
          ]}
          theme="dark"
        />
      </QueryClientProvider>
    );
    switchMode();
    expect((await screen.findByText('Selected moves')).closest('li')).toHaveTextContent(
      'charmander'
    );
    expect(screen.getByText('Type estimate').closest('li')).toHaveTextContent('charmeleon');
    expect(screen.getByText('grass').closest('tr')).toHaveTextContent('grass–✓1');
  });
  it('labels a same-type estimate when there are no selected moves', () => {
    show([]);
    switchMode();
    expect(screen.getByText('Type estimate')).toBeVisible();
    expect(screen.getAllByText('✓')).toHaveLength(4);
    expect(fetchPokemonMoves).not.toHaveBeenCalled();
  });
  it('checks the regional form and counts each member just once for multiple matching attacks', async () => {
    show(['Freeze Dry', 'Grass Knot'], { formId: 10100 });
    switchMode();
    await screen.findByRole('table', { name: 'Team Coverage' });
    expect(fetchPokemonMoves).toHaveBeenCalledWith(10100);
    expect(screen.getByText('water').closest('tr')).toHaveTextContent('water✓1');
    expect(screen.getByText('rock').closest('tr')).toHaveTextContent('rock✓1');
  });
  it('applies the Freeze-Dry exception for water', async () => {
    show(['Freeze-Dry']);
    switchMode();
    expect((await screen.findByText('water')).closest('tr')).toHaveTextContent('water✓1');
  });
  it.each(['unknown', 'offline'])(
    'keeps unresolved %s results distinct from zero hits',
    async (reason) => {
      if (reason === 'offline')
        vi.mocked(fetchPokemonMoves).mockRejectedValue(new Error('offline'));
      show(['missing']);
      switchMode();
      expect(await screen.findByText(/Coverage unavailable/)).toBeVisible();
      expect(screen.queryByRole('table')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Defensive' }));
      expect(screen.getByRole('table', { name: 'Team Weakness' })).toBeVisible();
    }
  );
});
