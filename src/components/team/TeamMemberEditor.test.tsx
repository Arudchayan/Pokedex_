import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import { renderWithProvider, setPokeapiServiceMock } from '../../test/utils';
import TeamMemberEditor from './TeamMemberEditor';
import { TeamMember } from '../../types';

describe('TeamMemberEditor', () => {
  const mockMember: TeamMember = {
    id: 1,
    name: 'bulbasaur',
    imageUrl: 'img1.png',
    shinyImageUrl: '',
    types: ['grass', 'poison'],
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

    // Check for tab roles (this will fail before implementation)
    const statsTab = screen.getByRole('tab', { name: /Stats & EVs/i });
    expect(statsTab).toBeInTheDocument();
    expect(statsTab).toHaveAttribute('aria-selected', 'false');

    fireEvent.click(statsTab);
    expect(statsTab).toHaveAttribute('aria-selected', 'true');

    // Check for accessible inputs (this will fail before implementation)
    // Using loose matching for "HP IV", "Attack EV slider" etc.
    expect(screen.getByLabelText(/^HP IV$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Attack EV slider$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Attack EV value$/i)).toBeInTheDocument();

    // Check nature tooltip/label on total
    // Assuming neutral nature by default
    const totalElements = screen.getAllByLabelText(/Total .* \(Neutral\)/i);
    expect(totalElements.length).toBeGreaterThan(0);
  });
});
