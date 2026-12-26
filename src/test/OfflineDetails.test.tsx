import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { defaultPokemonDetails, renderWithProvider, setPokeapiServiceMock } from './utils';
import PokemonDetailView from '../components/shared/PokemonDetailView';
import TeamMemberEditor from '../components/team/TeamMemberEditor';
import { pokemonDetailsQueryKey } from '../services/pokemonDetailsQuery';
import { pokemonMovesQueryKey } from '../services/pokemonMovesQuery';

vi.mock('../components/pokemon-detail/EncountersTab', () => ({ default: () => null }));

const profileKey = pokemonDetailsQueryKey(1);
const movesKey = pokemonMovesQueryKey(1);
let client: QueryClient;
const member = {
  id: 1,
  name: 'bulbasaur',
  abilities: ['overgrow'],
  types: defaultPokemonDetails.types,
  stats: defaultPokemonDetails.stats,
  imageUrl: 'regular.png',
  shinyImageUrl: 'shiny.png',
  flavorText: '',
  selectedMoves: ['tackle'],
  selectedNature: 'Timid',
  selectedItem: 'choice-band',
};

beforeEach(() => {
  setPokeapiServiceMock();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  onlineManager.setOnline(false);
});

afterEach(() => {
  client.clear();
  onlineManager.setOnline(true);
});

function openEditor() {
  const save = vi.fn();
  const close = vi.fn();
  const view = renderWithProvider(
    <QueryClientProvider client={client}>
      <TeamMemberEditor member={member} theme="dark" onClose={close} onSave={save} />
    </QueryClientProvider>
  );
  return { ...view, save, close };
}

it('resumes an uncached profile and keeps it visible while its moves are paused', async () => {
  const close = vi.fn();
  renderWithProvider(
    <QueryClientProvider client={client}>
      <PokemonDetailView pokemonId={1} onClose={close} />
    </QueryClientProvider>
  );
  expect(client.getQueryState(profileKey)).toMatchObject({
    status: 'pending',
    fetchStatus: 'paused',
  });
  expect(await screen.findByText(/offline.*details.*reconnect/i)).toHaveAttribute('role', 'status');
  expect(screen.getByLabelText('Close')).toBeEnabled();
  act(() => onlineManager.setOnline(true));
  const moves = (await screen.findByText('Moves', { selector: 'h3' }, { timeout: 5000 })).closest(
    'button'
  )!;
  act(() => onlineManager.setOnline(false));
  fireEvent.click(moves);
  expect(await screen.findByText(/offline.*moves.*reconnect/i)).toBeVisible();
  expect(moves).toBeEnabled();
  act(() => onlineManager.setOnline(true));
  await waitFor(() => expect(client.getQueryData(movesKey)).toEqual(defaultPokemonDetails.moves));
  await waitFor(() => expect(screen.queryByText(/offline.*reconnect/i)).toBeNull());
});

it('allows dismissal without saving while the editor awaits details', async () => {
  const { close, save, unmount } = openEditor();
  expect(await screen.findByText(/offline.*details.*reconnect/i)).toBeVisible();
  expect(screen.queryByText('Save Changes')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(close).toHaveBeenCalledOnce();
  unmount();
  act(() => onlineManager.setOnline(true));
  expect(save).not.toHaveBeenCalled();
});

it('waits for missing moves before allowing a cached member to be saved', async () => {
  client.setQueryData(profileKey, defaultPokemonDetails);
  const { save } = openEditor();
  expect(await screen.findByText(/offline.*moves.*reconnect/i)).toBeVisible();
  expect(client.getQueryState(movesKey)?.fetchStatus).toBe('paused');
  expect(screen.queryByText('Save Changes')).toBeNull();
  act(() => onlineManager.setOnline(true));
  fireEvent.click(await screen.findByRole('button', { name: 'Save Changes' }));
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      selectedMoves: ['tackle'],
      selectedNature: 'Timid',
      selectedItem: 'choice-band',
    })
  );
});

it('keeps a draft made with stale cached data through reconnect and item recovery', async () => {
  client.setQueryData(profileKey, defaultPokemonDetails, { updatedAt: 1 });
  client.setQueryData(movesKey, defaultPokemonDetails.moves, { updatedAt: 1 });
  const { save } = openEditor();
  const nature = await screen.findByLabelText('Nature');
  expect(client.getQueryState(profileKey)?.fetchStatus).toBe('paused');
  expect(screen.getByText(/offline.*item search/i)).toBeVisible();
  fireEvent.change(nature, { target: { value: 'Hardy' } });
  act(() => onlineManager.setOnline(true));
  await waitFor(() => expect(client.getQueryState(movesKey)?.dataUpdatedAt).toBeGreaterThan(1));
  await waitFor(() => expect(screen.queryByText(/offline.*item search/i)).toBeNull());
  expect(nature).toHaveValue('Hardy');
  fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({ selectedNature: 'Hardy', selectedItem: 'choice-band' })
  );
});
