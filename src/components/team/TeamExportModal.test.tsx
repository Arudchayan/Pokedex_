import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { TeamMember } from '../../types';
import { usePokemonStore } from '../../store/usePokemonStore';
import { renderWithProvider, setPokeapiServiceMock } from '../../test/utils';
import TeamExportModal from './TeamExportModal';

const existing: TeamMember = {
  id: 1,
  name: 'bulbasaur',
  selectedItem: 'Berry',
  imageUrl: '',
  shinyImageUrl: '',
  types: ['grass'],
  flavorText: '',
  stats: [],
  abilities: [],
};

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
  vi.restoreAllMocks();
  usePokemonStore.setState({ team: [], teamCustomizations: {}, history: [], future: [] });
});

async function prepareImport(text: string, team = [existing]) {
  setPokeapiServiceMock();
  usePokemonStore.getState().setTeam(team);
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  const onClose = vi.fn();
  renderWithProvider(<TeamExportModal isOpen onClose={onClose} team={team} />);
  await waitFor(() =>
    expect(usePokemonStore.getState().masterPokemonList.length).toBeGreaterThan(0)
  );
  const previous = usePokemonStore.getState();
  expect(screen.getByRole('textbox', { name: 'Showdown team to export' })).toHaveAttribute(
    'readonly'
  );
  fireEvent.click(screen.getByRole('button', { name: 'Import' }));
  const input = screen.getByRole('textbox', { name: 'Showdown team to import' });
  fireEvent.change(input, { target: { value: text } });
  const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Import Team' }));
  return { input, submit, confirm, previous, onClose };
}

it('identifies the member whose nature needs correcting before Showdown export', async () => {
  setPokeapiServiceMock();
  const team = [{ ...existing, selectedNature: 'Ability: Legacy' }];
  renderWithProvider(<TeamExportModal isOpen onClose={vi.fn()} team={team} />);
  const output = screen.getByRole('textbox', { name: 'Showdown team to export' });
  expect(output).toHaveAccessibleDescription(/choose a valid nature.*bulbasaur/i);
  expect(output).toHaveValue('Bulbasaur @ Berry\nUnrecognized nature: Ability: Legacy');
  expect(team[0].selectedNature).toBe('Ability: Legacy');
});

it.each(['before import', 'after confirmation'])(
  'keeps the draft when storage changes %s',
  async (when) => {
    const { input, submit, confirm, previous, onClose } = await prepareImport(
      'Charmander',
      when === 'before import' ? [] : [existing]
    );
    const before = localStorage.getItem('pokedex-storage');
    const restored = JSON.stringify({ version: 1, state: { team: [25], favorites: [25] } });
    if (when === 'after confirmation') {
      confirm.mockReturnValue(true);
      submit();
      expect(confirm).toHaveBeenCalledOnce();
    }
    // A native dialog can delay visibility of the other tab's write until the next task.
    localStorage.setItem('pokedex-storage', restored);
    if (when === 'before import') submit();
    await waitFor(() => expect(input).toHaveAccessibleDescription(/another tab changed/i));
    expect(input).toHaveValue('Charmander');
    expect(usePokemonStore.getState().history).toBe(previous.history);
    expect(localStorage.getItem('pokedex-storage')).toBe(restored);
    expect(screen.queryByText(/successfully imported/i)).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    cleanup();
    if (before === null) localStorage.removeItem('pokedex-storage');
    else localStorage.setItem('pokedex-storage', before);
    await usePokemonStore.persist.rehydrate();
  }
);

it('keeps the draft if the store rejects a confirmed replacement', async () => {
  const { input, submit, confirm, onClose } = await prepareImport('Charmander');
  confirm.mockReturnValue(true);
  vi.spyOn(usePokemonStore.getState(), 'setTeam').mockReturnValueOnce(false);
  submit();
  await waitFor(() => expect(input).toHaveAccessibleDescription(/another tab changed/i));
  expect(screen.queryByText(/successfully imported/i)).toBeNull();
  expect(onClose).not.toHaveBeenCalled();
});

it.each([
  ['Bulbasaur\n- Tackle\n- Growl\n- Vine Whip\n- Rest\n- Protect', /more than four moves/i],
  [
    'Bulbasaur\n\nIvysaur\n\nVenusaur\n\nCharmander\n\nCharmeleon\n\nCharizard\n\nSquirtle',
    /at most 6/i,
  ],
  ['Bulbasaur\n\nBud (Bulbasaur) @ Berry', /duplicate species/i],
  ['Bulbasaur\n\nUnknown', /not recognized/i],
  ['Bulbasaur\nCharmander', /line 2:.*blank line/i],
  ['Bulbasaur\nEVs: 999 Atk', /invalid EVs.*252/i],
  ['Bulbasaur\n\nCharmander\nTera Type: Fire', /set 2, line 2:.*Tera Type: Fire/i],
  ['Bulbasaur\nAbility: Overgrow\nAbility: Chlorophyll', /only one ability/i],
])('rejects an invalid roster without replacing the team: %s', async (text, error) => {
  const { input, submit, confirm, previous, onClose } = await prepareImport(text);
  submit();
  expect(input).toHaveAccessibleDescription(error);
  expect(input).toHaveValue(text);
  expect(confirm).not.toHaveBeenCalled();
  expect(usePokemonStore.getState().team).toBe(previous.team);
  expect(usePokemonStore.getState().teamCustomizations).toBe(previous.teamCustomizations);
  expect(screen.queryByText(/successfully imported/i)).not.toBeInTheDocument();
  expect(onClose).not.toHaveBeenCalled();
});

it.each(['Bulbasaur @ Seed', 'Charmander @ Charcoal'])(
  'keeps %s editable on cancel and imports only after confirmation',
  async (text) => {
    const { input, submit, confirm, previous, onClose } = await prepareImport(text);
    submit();
    expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/replace your current team/i));
    expect(input).toHaveValue(text);
    expect(onClose).not.toHaveBeenCalled();
    expect(usePokemonStore.getState().history).toBe(previous.history);
    expect(screen.queryByText(/successfully imported/i)).not.toBeInTheDocument();

    confirm.mockReturnValue(true);
    submit();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    const id = text.startsWith('Bulbasaur') ? 1 : 4;
    expect(usePokemonStore.getState().team).toEqual([id]);
    expect(usePokemonStore.getState().teamCustomizations[id].selectedItem).toBe(
      text.split('@ ')[1]
    );
  }
);

it('skips an identical import without replacing the build', async () => {
  const { submit, confirm, previous } = await prepareImport('Bulbasaur @ Berry');
  submit();
  expect(confirm).not.toHaveBeenCalled();
  expect(usePokemonStore.getState().history).toBe(previous.history);
});

it('imports into an empty team without confirmation', async () => {
  const { submit, confirm } = await prepareImport('Charmander\n\nBulbasaur', []);
  submit();
  expect(confirm).not.toHaveBeenCalled();
  expect(usePokemonStore.getState().team).toEqual([4, 1]);
});
