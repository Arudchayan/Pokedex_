import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterAll, expect, it, vi } from 'vitest';
import {
  defaultPokemonDetails as template,
  fetchPokemonMovesMock as moves,
  renderWithProvider,
  setPokeapiServiceMock,
} from '../utils';
import PokemonDetailView from '../../components/shared/PokemonDetailView';
import TeamMemberEditor from '../../components/team/TeamMemberEditor';

const network = vi.hoisted(() => {
  const fetch = vi.fn(() => {
    throw new Error('Regional team tests must use local fixtures');
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
});

afterAll(() => {
  vi.unstubAllGlobals();
  expect(network).not.toHaveBeenCalled();
});

it('adds Alolan Raichu, uses its learnset in details and editor, and declines unsupported forms', async () => {
  const base = {
    ...template.forms[0],
    id: 26,
    name: 'raichu',
    types: ['electric'],
    abilities: [{ name: 'static' }],
  };
  const alola = {
    ...base,
    id: 10100,
    name: 'raichu-alola',
    formName: 'alola',
    isDefault: false,
    types: ['electric', 'psychic'],
    abilities: [{ name: 'surge-surfer' }],
  };
  const other = { ...alola, id: 99999, name: 'raichu-other', formName: 'other' };
  setPokeapiServiceMock({
    fetchPokemonDetails: { ...template, ...base, forms: [base, alola, other] },
  });
  const add = vi.fn();
  const view = renderWithProvider(
    <PokemonDetailView pokemonId={26} onClose={vi.fn()} onAddToTeam={add} />
  );
  fireEvent.click(await screen.findByText('Forms & Variants'));
  fireEvent.click(screen.getByText('other'));
  expect(screen.getByRole('button', { name: /unavailable for teams/i })).toBeDisabled();
  fireEvent.click(screen.getByText('alola'));
  expect(screen.getByRole('heading', { name: 'raichu-alola' })).toBeVisible();
  fireEvent.click(screen.getByText('Moves'));
  await waitFor(() => expect(moves).toHaveBeenCalledWith(10100));
  fireEvent.click(screen.getByText('Add to team'));
  const member = add.mock.calls[0][0];
  expect(member).toMatchObject({ id: 26, formId: 10100, name: 'raichu-alola', types: alola.types });
  view.unmount();
  moves.mockClear();
  renderWithProvider(
    <TeamMemberEditor member={member} theme="dark" onClose={vi.fn()} onSave={vi.fn()} />
  );
  expect(await screen.findByLabelText('Ability')).toHaveValue('surge-surfer');
  expect(moves).toHaveBeenCalledWith(10100);
});
