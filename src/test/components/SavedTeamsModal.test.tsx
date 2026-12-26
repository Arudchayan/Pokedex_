import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import SavedTeamsModal from '../../components/team/SavedTeamsModal';
import { TeamMember } from '../../types';
import { usePokemonStore } from '../../store/usePokemonStore';

const mockTeam: TeamMember[] = [
  {
    id: 1,
    name: 'bulbasaur',
    types: ['grass', 'poison'],
    imageUrl: 'img.png',
    shinyImageUrl: 'shiny.png',
    stats: [],
    moves: [],
    item: null,
    nature: 'Adamant',
    ivs: {},
    evs: {},
    level: 50,
    ability: 'Overgrow',
  },
];

const mockSavedTeams = [
  {
    id: 'team-1',
    name: 'My Team 1',
    team: mockTeam,
    updatedAt: Date.now(),
  },
];

describe('SavedTeamsModal', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    // Set up the Zustand store with mock saved teams
    usePokemonStore.setState({
      savedTeams: mockSavedTeams,
    });
  });

  it('renders correctly when open', () => {
    render(
      <SavedTeamsModal
        isOpen={true}
        onClose={() => {}}
        currentTeam={mockTeam}
        onLoadTeam={() => {}}
        theme="light"
      />
    );

    expect(screen.getByText('Saved Teams')).toBeDefined();
    expect(screen.getByText('My Team 1')).toBeDefined();
    expect(screen.getByPlaceholderText('e.g., Rain Dance Team')).toBeDefined();
    // Verify accessibility label added
    expect(screen.getByLabelText('New team name')).toBeDefined();
  });

  it('keeps the name across closing for backup and clears it after saving in a freed slot', async () => {
    // Populate all six places, avoiding hundreds of nested empty-slot placeholders.
    const fullTeam = [
      'bulbasaur',
      'ivysaur',
      'venusaur',
      'charmander',
      'charmeleon',
      'charizard',
    ].map((name, i) => ({ ...mockTeam[0], name, id: i + 1 }));
    const savedTeams = Array.from({ length: 50 }, (_, i) => ({
      ...mockSavedTeams[0],
      id: String(i),
      team: fullTeam,
    }));
    usePokemonStore.setState({ savedTeams });
    const open = () => {
      const view = render(
        <SavedTeamsModal
          isOpen
          onClose={() => view.unmount()}
          currentTeam={mockTeam}
          onLoadTeam={() => {}}
          theme="light"
        />
      );
    };
    open();
    const name = screen.getByLabelText('New team name');
    // Check the Save button's name directly without computing the names of
    // 100 unrelated Load and Delete buttons on every lookup.
    const saveButton = () => {
      const button = screen.getByText('Save', { selector: 'button' });
      expect(button).toBeVisible();
      expect(button).toHaveRole('button');
      expect(button).toHaveAccessibleName('Save');
      return button;
    };
    const save = saveButton();
    fireEvent.change(name, { target: { value: 'Storm' } });
    fireEvent.keyDown(name, { key: 'Enter' });
    expect(save).toBeDisabled();
    expect(save).toHaveAccessibleDescription(/50.*export.*delete/i);
    expect(usePokemonStore.getState().savedTeams).toBe(savedTeams);
    fireEvent.click(screen.getByLabelText('Close'));
    expect(screen.queryByLabelText('New team name')).toBeNull();
    open();
    fireEvent.click(screen.getAllByLabelText('Delete team')[0]);
    fireEvent.click(screen.getByLabelText('Confirm deletion'));
    const restoredName = screen.getByLabelText('New team name');
    expect(restoredName).toHaveValue('Storm');
    expect(screen.queryByText(/slots are full/i)).toBeNull();
    expect(usePokemonStore.getState().savedTeams).toEqual(savedTeams.slice(1));
    expect(localStorage.getItem('pokedex-storage')).not.toContain('Storm');
    const availableSave = saveButton();
    expect(availableSave).toBeEnabled();
    fireEvent.click(availableSave);
    await waitFor(() => expect(restoredName).toHaveValue(''));
    expect(restoredName).toBeInTheDocument();
    expect(usePokemonStore.getState().savedTeams[0].name).toBe('Storm');
    fireEvent.click(screen.getByLabelText('Close'));
    open();
    expect(screen.getByLabelText('New team name')).toHaveValue('');
  });

  it('finds the last of 50 rosters by team or species and loads the original members', () => {
    const savedTeams = Array.from({ length: 50 }, (_, i) => ({
      ...mockSavedTeams[0],
      id: String(i),
      name: `Squad ${i + 1}`,
      team: i === 49 ? [{ ...mockTeam[0], name: 'pikachu', id: 25 }] : mockTeam,
    }));
    usePokemonStore.setState({ savedTeams });
    const load = vi.fn();
    render(
      <SavedTeamsModal
        isOpen
        currentTeam={mockTeam}
        onLoadTeam={load}
        onClose={vi.fn()}
        theme="dark"
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Show more teams' }));
    expect(screen.getByText('Squad 16')).toBeVisible();
    const search = screen.getByRole('searchbox', { name: 'Find a team or Pokémon' });
    fireEvent.change(search, { target: { value: 'squad 50' } });
    expect(screen.getByText('Squad 50')).toBeVisible();
    fireEvent.change(search, { target: { value: 'missing' } });
    expect(screen.getByText('No matching teams.')).toBeVisible();
    fireEvent.change(search, { target: { value: 'PiKaChu' } });
    fireEvent.click(screen.getByRole('button', { name: 'Load' }));
    expect(load).toHaveBeenCalledWith(savedTeams[49].team);
    expect(usePokemonStore.getState().savedTeams).toBe(savedTeams);
  });

  it('requires confirmation to delete a team', () => {
    render(
      <SavedTeamsModal
        isOpen={true}
        onClose={() => {}}
        currentTeam={mockTeam}
        onLoadTeam={() => {}}
        theme="light"
      />
    );

    const deleteBtn = screen.getByLabelText('Delete team');

    // First click: Should NOT delete, but change text
    fireEvent.click(deleteBtn);
    expect(screen.getByText('Confirm deletion')).toBeVisible();

    // Verify aria-label change
    expect(screen.getByLabelText('Confirm deletion')).toBeDefined();

    // Second click: Should delete via Zustand store
    fireEvent.click(deleteBtn);

    // The team should disappear from the UI (store is updated)
    expect(screen.queryByText('My Team 1')).toBeNull();
  });
});
