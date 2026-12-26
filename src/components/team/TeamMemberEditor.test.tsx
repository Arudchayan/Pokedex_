import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import { renderWithProvider, setPokeapiServiceMock } from '../../test/utils';
import TeamMemberEditor from './TeamMemberEditor';
import { usePokemonStore } from '../../store/usePokemonStore';
import { TeamMember } from '../../types';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import userEvent from '@testing-library/user-event';
import * as detailsQuery from '../../services/pokemonDetailsQuery';
import { compressTeam, decompressTeam } from '../../utils/urlCompression';

describe('TeamMemberEditor', () => {
  const mockMember: TeamMember = {
    id: 1,
    name: 'bulbasaur',
    imageUrl: 'img1.png',
    shinyImageUrl: '',
    types: ['grass', 'poison'],
    abilities: [],
    flavorText: '',
    stats: [
      { name: 'hp', value: 45 },
      { name: 'attack', value: 49 },
      { name: 'defense', value: 49 },
      { name: 'special-attack', value: 65 },
      { name: 'special-defense', value: 65 },
      { name: 'speed', value: 45 },
    ],
  };

  const onClose = vi.fn();
  const onSave = vi.fn();

  it('closes on saving a reopened member unchanged without adding history', async () => {
    setPokeapiServiceMock();
    const close = vi.fn();
    const store = usePokemonStore.getState();
    store.setTeam([mockMember]);
    const open = () =>
      renderWithProvider(
        <TeamMemberEditor
          member={{ ...mockMember, ...usePokemonStore.getState().teamCustomizations[1] }}
          onSave={(updates) => store.updateTeamMember(1, updates)}
          onClose={close}
          theme="dark"
        />
      );
    const first = open();
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Shiny' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(close).toHaveBeenCalledOnce();
    first.unmount();
    const history = usePokemonStore.getState().history;
    const second = open();
    expect(await screen.findByRole('checkbox', { name: 'Shiny' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(close).toHaveBeenCalledTimes(2);
    expect(usePokemonStore.getState().history).toBe(history);
    second.unmount();
    usePokemonStore.setState({ team: [], teamCustomizations: {}, history: [], future: [] });
  });

  it('saves a shiny toggle without expanding legacy stat maps past the backup limit', async () => {
    setPokeapiServiceMock();
    const close = vi.fn();
    const ivs = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`legacy${i}`, i]));
    const evs = { ...ivs, hp: 0, attack: 12 };
    const member = { ...mockMember, isShiny: false, ivs, evs };
    const store = usePokemonStore.getState();
    store.setTeam([member]);
    try {
      renderWithProvider(
        <TeamMemberEditor
          member={member}
          onSave={(updates) => store.updateTeamMember(1, updates)}
          onClose={close}
          theme="dark"
        />
      );
      fireEvent.click(await screen.findByRole('checkbox', { name: 'Shiny' }));
      fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
      expect(close).toHaveBeenCalledOnce();
      const saved = usePokemonStore.getState().teamCustomizations[1];
      expect(saved.isShiny).toBe(true);
      expect(saved.ivs).toEqual(ivs);
      expect(saved.evs).toEqual(evs);
    } finally {
      usePokemonStore.setState({ team: [], teamCustomizations: {}, history: [], future: [] });
    }
  });

  async function openStats(member: TeamMember) {
    setPokeapiServiceMock();
    const save = vi.fn();
    renderWithProvider(
      <TeamMemberEditor member={member} onClose={vi.fn()} onSave={save} theme="dark" />
    );
    const nature = await screen.findByLabelText('Nature');
    fireEvent.click(screen.getByText('Stats & EVs'));
    return { save, nature };
  }

  it('applies a lowercase shared nature to both stats without rewriting the link value', async () => {
    const link = compressTeam([{ ...mockMember, selectedNature: 'jolly' }]);
    const [member] = decompressTeam(link, [mockMember]);
    const { save, nature } = await openStats(member);
    expect(nature).toHaveValue('Jolly');
    expect(screen.getByLabelText('Total speed (Boosted)')).toBeVisible();
    expect(screen.getByLabelText('Total special attack (Hindered)')).toBeVisible();
    fireEvent.click(screen.getByText('Save Changes'));
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ selectedNature: 'jolly' }));
  });

  it.each([false, true])(
    'keeps an unknown nature unless explicitly replaced (%s)',
    async (replace) => {
      const selectedNature = '  Legacy Nature  ';
      const { save } = await openStats({ ...mockMember, selectedNature });
      expect(screen.getByText(/assume a neutral nature/i)).toBeVisible();
      expect(screen.getAllByLabelText(/Total .* \(Neutral\)/)).toHaveLength(6);
      fireEvent.click(screen.getByText('Moves & Info'));
      const select = screen.getByLabelText('Nature');
      expect(select).toHaveValue(selectedNature);
      if (replace) {
        fireEvent.change(select, { target: { value: 'Hardy' } });
        expect(screen.queryByText(/assume a neutral nature/i)).toBeNull();
      }
      fireEvent.click(screen.getByText('Save Changes'));
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({ selectedNature: replace ? 'Hardy' : selectedNature })
      );
    }
  );

  it('budgets only real stats and saves both max EVs with all legacy entries', async () => {
    const legacy = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`legacy${i}`, i]));
    const evs = { ...legacy, hp: 0, attack: 12 };
    const { save } = await openStats({ ...mockMember, evs, ivs: legacy });
    expect(screen.getByText('EVs (12/510)')).toBeVisible();
    fireEvent.change(screen.getByLabelText('attack EV value'), { target: { value: '252' } });
    fireEvent.change(screen.getByLabelText('speed EV slider'), { target: { value: '252' } });
    expect(screen.getByText('EVs (504/510)')).toBeVisible();
    fireEvent.change(screen.getByLabelText('hp EV value'), { target: { value: '12' } });
    expect(screen.getByLabelText('hp EV value')).toHaveValue(6);
    fireEvent.change(screen.getByLabelText('hp EV value'), { target: { value: '0' } });
    fireEvent.click(screen.getByText('Save Changes'));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ evs: { ...evs, attack: 252, speed: 252 }, ivs: legacy })
    );
  });

  it('blocks an over-budget shared spread on both tabs until corrected to exactly 510', async () => {
    const evs = { hp: 252, attack: 252, speed: 252 };
    const [shared] = decompressTeam(compressTeam([{ ...mockMember, evs }]), [mockMember]);
    const member = { ...shared, evs: { ...shared.evs, legacy: 55 } };
    const { save } = await openStats(member);
    const button = screen.getByText('Save Changes');
    expect(screen.getByText('EVs (756/510)')).toBeVisible();
    expect(screen.getByRole('alert')).toHaveTextContent(/reduce the total to 510/i);
    expect(button).toBeDisabled();
    fireEvent.click(button);
    fireEvent.click(screen.getByText('Moves & Info'));
    expect(screen.getByRole('alert')).toHaveTextContent(/Stats & EVs/);
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Stats & EVs'));
    const hp = screen.getByLabelText('hp EV value');
    expect(hp).toHaveValue(252);
    fireEvent.change(hp, { target: { value: '6' } });
    expect(screen.getByText('EVs (510/510)')).toBeVisible();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(button).toBeEnabled();
    fireEvent.click(screen.getByText('Moves & Info'));
    fireEvent.click(button);
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ evs: { ...evs, hp: 6, legacy: 55 } })
    );
    expect(member.evs.hp).toBe(252);
  });

  it('guards both backup maps and allows sparse preset edits at exactly 16 entries', async () => {
    const legacy = Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`legacy${i}`, i]));
    const ivs = { ...legacy, hp: 31, attack: 0 };
    const { save } = await openStats({ ...mockMember, evs: legacy, ivs });
    fireEvent.click(screen.getByText('Fast Physical'));
    expect(screen.getByText('EVs (508/510)')).toBeVisible();
    const button = screen.getByText('Save Changes');
    expect(button).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent(/16 entries/);
    fireEvent.change(screen.getByLabelText('defense EV value'), { target: { value: '0' } });
    expect(button).toBeEnabled();
    fireEvent.change(screen.getByLabelText('speed IV'), { target: { value: '0' } });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText('speed IV'), { target: { value: '31' } });
    fireEvent.click(button);
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ evs: { ...legacy, attack: 252, speed: 252 }, ivs })
    );
  });

  it('keeps the editor and its draft open when saving is rejected', async () => {
    setPokeapiServiceMock();
    const close = vi.fn();
    const reject = vi.fn(() => false);
    renderWithProvider(
      <TeamMemberEditor member={mockMember} onClose={close} onSave={reject} theme="dark" />
    );
    const shiny = await screen.findByRole('checkbox', { name: 'Shiny' });
    fireEvent.click(shiny);
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(reject).toHaveBeenCalledOnce();
    expect(screen.getByRole('alert')).toHaveTextContent(/could not save changes/i);
    expect(close).not.toHaveBeenCalled();
    expect(shiny).toBeChecked();
  });

  const items = ['choice-band', 'choice-scarf'].map((name, id) => ({
    id,
    name,
    cost: 0,
    flavorText: '',
    imageUrl: `${name}.png`,
  }));

  it('pairs light and dark error text with contrasting backgrounds and a readable exit', async () => {
    const details = vi.spyOn(detailsQuery, 'fetchPokemonDetailsQuery').mockResolvedValue(null);
    const close = vi.fn();
    try {
      renderWithProvider(
        <TeamMemberEditor member={mockMember} theme="dark" onSave={onSave} onClose={close} />
      );
      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(/failed to load/i);
      expect(alert).toHaveClass('text-red-700', 'dark:text-red-300');
      expect(alert.parentElement).toHaveClass('bg-white', 'dark:bg-slate-900');
      const exit = screen.getByRole('button', { name: 'Close' });
      expect(exit).toHaveClass('bg-slate-200', 'text-slate-900');
      fireEvent.click(exit);
      expect(close).toHaveBeenCalledOnce();
    } finally {
      details.mockRestore();
    }
  });

  it('dismisses suggestions, editor and mobile builder in order with Escape', async () => {
    setPokeapiServiceMock({ fetchAllItems: items });
    const user = userEvent.setup();
    const closeBuilder = vi.fn();
    function MobileBuilder() {
      const ref = React.useRef<HTMLDivElement>(null);
      const [open, setOpen] = React.useState(false);
      useFocusTrap({ active: true, containerRef: ref, onEscape: closeBuilder });
      return (
        <div role="dialog" aria-label="Team builder" ref={ref}>
          <button onClick={() => setOpen(true)}>Edit member</button>
          {open && (
            <TeamMemberEditor
              member={mockMember}
              theme="dark"
              onSave={onSave}
              onClose={() => setOpen(false)}
            />
          )}
        </div>
      );
    }
    renderWithProvider(<MobileBuilder />);
    const trigger = screen.getByRole('button', { name: 'Edit member' });
    await user.click(trigger);
    const editor = screen.getByRole('dialog', { name: 'Edit bulbasaur' });
    expect(editor).toHaveAttribute('aria-modal', 'true');
    expect(editor).toHaveFocus();
    const save = await within(editor).findByRole('button', { name: 'Save Changes' });
    await user.tab({ shift: true });
    expect(save).toHaveFocus();
    await user.tab();
    expect(within(editor).getByRole('checkbox', { name: 'Shiny' })).toHaveFocus();
    const nature = within(editor).getByLabelText('Nature');
    await user.selectOptions(nature, 'Timid');
    const input = within(editor).getByRole('combobox', { name: 'Held Item' });
    await user.type(input, 'choice');
    await user.keyboard('{ArrowDown}');
    expect(within(editor).getByRole('listbox')).toBeVisible();
    await user.keyboard('{Escape}');
    expect(within(editor).queryByRole('listbox')).toBeNull();
    expect(input).toHaveFocus();
    expect(input).toHaveValue('choice');
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(input).not.toHaveAttribute('aria-activedescendant');
    expect(nature).toHaveValue('Timid');
    expect(closeBuilder).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(editor).not.toBeInTheDocument();
    expect(closeBuilder).not.toHaveBeenCalled();
    expect(trigger).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(closeBuilder).toHaveBeenCalledOnce();
  });

  it('navigates held items in both directions and saves the highlighted choice', async () => {
    setPokeapiServiceMock({ fetchAllItems: items });
    const user = userEvent.setup();
    const save = vi.fn();
    renderWithProvider(
      <TeamMemberEditor member={mockMember} onClose={onClose} onSave={save} theme="dark" />
    );
    expect(await screen.findByLabelText('Ability')).toHaveValue('overgrow');
    const input = screen.getByLabelText('Held Item');
    await user.type(input, 'choice');
    await user.keyboard('{ArrowDown}');
    const list = screen.getByRole('listbox');
    expect(input).toHaveAttribute('aria-controls', list.id);
    expect(input).toHaveAttribute(
      'aria-activedescendant',
      within(list).getByRole('option', { name: 'choice band' }).id
    );
    await user.keyboard('{ArrowUp}');
    expect(within(list).getByRole('option', { selected: true })).toHaveTextContent('choice scarf');
    await user.keyboard('{Enter}');
    expect(input).toHaveFocus();
    expect(input).toHaveValue('choice-scarf');
    expect(list).not.toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ selectedItem: 'choice-scarf' }));
  });

  it('reopens dismissed suggestions by click or ArrowDown without refocusing', async () => {
    setPokeapiServiceMock({ fetchAllItems: items });
    const user = userEvent.setup();
    renderWithProvider(
      <TeamMemberEditor member={mockMember} onClose={onClose} onSave={onSave} theme="dark" />
    );
    const input = await screen.findByLabelText('Held Item');
    await user.type(input, 'choice');
    await user.keyboard('{Escape}');
    expect(input).toHaveFocus();
    await user.click(input);
    expect(screen.getByRole('listbox')).toBeVisible();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    await user.keyboard('{ArrowDown}{Enter}');
    expect(input).toHaveValue('choice-band');
  });

  it.each(['select', 'clear'])('blocks saving an edited item until %s', async (action) => {
    setPokeapiServiceMock({ fetchAllItems: items });
    const user = userEvent.setup();
    const save = vi.fn();
    renderWithProvider(
      <TeamMemberEditor
        member={{ ...mockMember, selectedItem: 'choice-band' }}
        onClose={onClose}
        onSave={save}
        theme="dark"
      />
    );
    const input = await screen.findByLabelText('Held Item');
    const button = screen.getByRole('button', { name: 'Save Changes' });
    expect(input).toHaveValue('choice-band');
    await user.click(input);
    await user.keyboard('{Control>}a{/Control}scarf{Escape}');
    expect(input).toHaveValue('scarf');
    expect(input).toHaveAccessibleDescription(/select a held item/i);
    expect(button).toBeDisabled();
    await user.click(button);
    expect(save).not.toHaveBeenCalled();
    if (action === 'select') {
      await user.click(input);
      await user.click(screen.getByRole('option', { name: 'choice scarf' }));
    } else {
      await user.clear(input);
    }
    expect(button).toBeEnabled();
    await user.click(button);
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ selectedItem: action === 'select' ? 'choice-scarf' : '' })
    );
  });

  it('exposes all legacy moves and requires explicit correction before saving', async () => {
    setPokeapiServiceMock();
    const save = vi.fn();
    const selectedMoves = ['a', 'b', 'c', 'd', 'e', 'f'];
    renderWithProvider(
      <TeamMemberEditor
        member={{ ...mockMember, selectedMoves }}
        onClose={onClose}
        onSave={save}
        theme="dark"
      />
    );
    const button = await screen.findByRole('button', { name: 'Save Changes' });
    expect(button).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('6 moves');
    expect(screen.getAllByRole('button', { name: /Remove move/ })).toHaveLength(6);
    fireEvent.click(screen.getByRole('button', { name: 'Remove move 1: a' }));
    expect(button).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Remove move 2: c' }));
    expect(screen.getByLabelText('Move 4')).toHaveValue('f');
    expect(button).toBeEnabled();
    fireEvent.click(button);
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ selectedMoves: ['b', 'd', 'e', 'f'] })
    );
    expect(selectedMoves).toHaveLength(6);
  });

  const move = (name: string, versionGroup: string, learnsetGeneration: number) => ({
    name,
    versionGroup,
    learnsetGeneration,
    type: 'grass',
    level: 1,
    learnMethod: 'level up',
    damageClass: 'physical',
    power: 40,
    accuracy: 100,
    pp: 35,
  });

  it('filters distinct moves by game and keeps incompatible and unknown saved values', async () => {
    const selectedMoves = ['vine-whip', 'trailblaze', 'legacy'];
    setPokeapiServiceMock({
      fetchPokemonMoves: [
        move('vine whip', 'red blue', 1),
        move('trailblaze', 'scarlet violet', 9),
        move('tackle', 'red blue', 1),
        move('tackle', 'scarlet violet', 9),
        move('growl', 'red blue', 1),
      ],
    });
    renderWithProvider(
      <TeamMemberEditor
        member={{ ...mockMember, selectedMoves }}
        onClose={onClose}
        onSave={onSave}
        theme="light"
      />
    );
    const filter = await screen.findByRole('combobox', { name: 'Game learnset' });
    const slot = within(screen.getByLabelText('Move 4'));
    expect(slot.getAllByRole('option', { name: /tackle/ })).toHaveLength(1);
    expect(slot.queryByRole('option', { name: /vine whip/ })).toBeNull();
    expect(screen.getByText(/Mixed-generation set/)).toBeVisible();
    expect(screen.getByText(/Game availability unknown: legacy/)).toBeVisible();
    fireEvent.change(filter, { target: { value: 'scarlet violet' } });
    expect(slot.queryByRole('option', { name: /growl/ })).toBeNull();
    expect(screen.getByLabelText('Move 1')).toHaveValue('vine-whip');
    expect(screen.getByText(/Outside this learnset: vine-whip/)).toBeVisible();
    fireEvent.click(screen.getByText('Save Changes'));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ selectedMoves }));
  });

  it('distinguishes different games in one generation and clears the warning on edit', async () => {
    setPokeapiServiceMock({
      fetchPokemonMoves: [
        move('growl', 'red blue', 1),
        move('tackle', 'yellow', 1),
        move('rest', 'yellow', 1),
      ],
    });
    renderWithProvider(
      <TeamMemberEditor
        member={{ ...mockMember, selectedMoves: ['growl', 'tackle'] }}
        onClose={onClose}
        onSave={onSave}
        theme="dark"
      />
    );
    expect(await screen.findByText(/No single game group/)).toBeVisible();
    expect(screen.queryByText(/Mixed-generation set/)).toBeNull();
    fireEvent.change(screen.getByLabelText('Move 1'), { target: { value: 'rest' } });
    expect(screen.queryByText(/No single game group/)).toBeNull();
  });

  it('renders stats tab with accessible inputs', async () => {
    setPokeapiServiceMock();
    renderWithProvider(
      <TeamMemberEditor member={mockMember} onClose={onClose} onSave={onSave} theme="dark" />
    );

    // Wait for data to load
    await waitFor(() => expect(screen.queryByText('Loading Editor...')).not.toBeInTheDocument());

    const statsTab = screen.getByRole('tab', { name: /Stats & EVs/i });
    expect(statsTab).toBeInTheDocument();
    expect(statsTab).toHaveAttribute('aria-selected', 'false');

    fireEvent.click(statsTab);
    expect(screen.getByLabelText('Level')).toHaveValue(100);
    expect(statsTab).toHaveAttribute('aria-selected', 'true');

    expect(screen.getByLabelText(/^HP IV$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Attack EV slider$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Attack EV value$/i)).toBeInTheDocument();

    const totals = screen.getAllByRole('status', { name: /^Total .* \(Neutral\)$/i });
    expect(totals).toHaveLength(6);
    for (const result of totals) {
      expect(result).toHaveAttribute('aria-live', 'off');
      expect(result).toHaveTextContent(/^\d+$/);
    }
  });
});
