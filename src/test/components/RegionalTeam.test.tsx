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
import { exportToShowdown, importFromShowdown } from '../../utils/teamExport';
import EntryHazardAnalysis from '../../components/calculators/EntryHazardAnalysis';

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

it.each([
  [undefined, 'levitate', 'Immune'],
  ['Neutralizing Gas', 'neutralizing-gas', 'Absorbs'],
  ['Levitate', 'levitate', 'Immune'],
  ['Unknown Gas!', 'Unknown Gas!', 'Absorbs'],
])(
  'keeps Galarian Weezing’s %s consistent across editing and hazards',
  async (label, value, toxic) => {
    const base = {
      ...template.forms[0],
      id: 110,
      name: 'weezing',
      abilities: [{ name: 'levitate' }],
    };
    const galar = {
      ...base,
      id: 10167,
      name: 'weezing-galar',
      abilities: [{ name: 'levitate' }, { name: 'neutralizing-gas' }, { name: 'misty-surge' }],
    };
    setPokeapiServiceMock({ fetchPokemonDetails: { ...template, ...base, forms: [base, galar] } });
    const text = label ? `Weezing-Galar\nAbility: ${label}` : 'Weezing-Galar';
    const [member] = importFromShowdown(text, [
      { ...template, ...base, abilities: ['levitate'], flavorText: '' },
    ]);
    const save = vi.fn();
    renderWithProvider(
      <>
        <TeamMemberEditor member={member} theme="dark" onClose={vi.fn()} onSave={save} />
        <EntryHazardAnalysis team={[member]} theme="dark" />
      </>
    );
    const select = await screen.findByLabelText('Ability');
    expect(select).toHaveValue(value);
    expect(select).toHaveDisplayValue(label ?? 'Levitate');
    const row = screen.getByRole('rowheader', { name: /weezing-galar/i }).closest('tr')!;
    expect(row.cells[3]).toHaveTextContent(toxic);
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(save.mock.calls[0][0].selectedAbility).toBe(label ?? 'levitate');
    expect(
      exportToShowdown([{ ...member, ...save.mock.calls[0][0] }])
        .split('\n')
        .slice(0, 2)
        .join('\n')
    ).toBe(`Weezing-Galar\nAbility: ${label ?? 'Levitate'}`);
    fireEvent.change(select, { target: { value: 'misty-surge' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(exportToShowdown([{ ...member, ...save.mock.calls[1][0] }])).toContain(
      '\nAbility: Misty Surge\n'
    );
  }
);

it.each([
  ["Dragon's Maw", 'dragons-maw', "Dragon's Maw"],
  ['soul-heart', 'soul-heart', 'Soul-Heart'],
  ['As One (Glastrier)', 'as-one-glastrier', 'As One (Glastrier)'],
])(
  'matches restored base ability %s and exports its Showdown spelling',
  async (selectedAbility, slug, label) => {
    const abilities = ['pressure', slug];
    setPokeapiServiceMock({
      fetchPokemonDetails: { ...template, abilities: abilities.map((name) => ({ name })) },
    });
    const member = { ...template, abilities, selectedAbility, flavorText: '' };
    renderWithProvider(
      <TeamMemberEditor member={member} theme="dark" onClose={vi.fn()} onSave={vi.fn()} />
    );
    expect(await screen.findByLabelText('Ability')).toHaveValue(slug);
    expect(exportToShowdown([member]).split('\n')[1]).toBe(`Ability: ${label}`);
  }
);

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
