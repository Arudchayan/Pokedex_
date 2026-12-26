import { describe, it, expect, vi } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderWithProvider } from '../../test/utils';
import TeamBuilder from './TeamBuilder';
import { PokemonListItem } from '../../types';

// Mock TypeBadge
vi.mock('./TypeBadge', () => ({
  default: ({ type }: { type: string }) => <span>{type}</span>,
}));

describe('TeamBuilder', () => {
  const mockTeam: PokemonListItem[] = [
    {
      id: 1,
      name: 'bulbasaur',
      imageUrl: 'img1.png',
      shinyImageUrl: '',
      types: ['grass', 'poison'],
      flavorText: '',
    },
    {
      id: 4,
      name: 'charmander',
      imageUrl: 'img4.png',
      shinyImageUrl: '',
      types: ['fire'],
      flavorText: '',
    },
  ];

  const onRemove = vi.fn();
  const onClear = vi.fn();
  const onSelect = vi.fn();
  const onUpdateTeamMember = vi.fn();
  const onLoadTeam = vi.fn();
  const onRandomize = vi.fn();
  const undo = vi.fn();
  const redo = vi.fn();
  const onReorderTeam = vi.fn();

  const defaultProps = {
    team: mockTeam,
    onRemove,
    onClear,
    onSelect,
    teamCapacity: 6,
    theme: 'dark' as const,
    onUpdateTeamMember,
    onLoadTeam,
    onRandomize,
    hasFilteredPokemon: true,
    undo,
    redo,
    canUndo: true,
    canRedo: true,
    onReorderTeam,
  };

  it('shows six numbered slot buttons and the main actions before adding members', () => {
    renderWithProvider(<TeamBuilder {...defaultProps} team={[]} canUndo={false} />);
    expect(screen.getByText('0/6')).toBeVisible();
    for (let i = 1; i <= 6; i++) {
      expect(
        screen.getByRole('button', { name: `Add a Pokémon to slot ${i} of 6` })
      ).toHaveTextContent(`Slot ${i}`);
    }
    expect(screen.getByRole('button', { name: 'Save or load a team' })).toHaveTextContent('Save');
    expect(screen.getByTitle('Undo')).toBeDisabled();
    expect(screen.getByTitle('Export Team')).toHaveTextContent('Export');
    expect(screen.getByLabelText('Show trainer card')).not.toBeVisible();
    fireEvent.click(screen.getByText('Team tools'));
    expect(screen.getByRole('button', { name: 'Show trainer card' })).toBeVisible();
  });

  it('renders current team members', () => {
    renderWithProvider(<TeamBuilder {...defaultProps} />);

    expect(screen.getByText('2/6')).toBeInTheDocument();
    expect(screen.getByText('bulbasaur')).toBeInTheDocument();
    expect(screen.getByText('charmander')).toBeInTheDocument();
  });

  it('uses combined typings for a shared weakness and distinguishes immunity from resistance', () => {
    const water = [7, 8].map((id) => ({
      ...mockTeam[0],
      id,
      name: `water-${id}`,
      types: ['water'],
    }));
    const ground = { ...mockTeam[0], id: 330, name: 'flygon', types: ['ground', 'dragon'] };
    const view = renderWithProvider(<TeamBuilder {...defaultProps} team={water} />);
    expect(screen.getByText(/2 weak to Electric by type. Look for a partner/)).toBeVisible();
    view.rerender(<TeamBuilder {...defaultProps} team={[...water, ground]} />);
    expect(screen.getByText(/2 weak to Electric by type/)).toHaveTextContent('flygon is immune.');
    view.rerender(<TeamBuilder {...defaultProps} team={[...water, mockTeam[0]]} />);
    expect(screen.getByText(/2 weak to Electric by type/)).toHaveTextContent(
      'bulbasaur resists it.'
    );
    view.rerender(
      <TeamBuilder {...defaultProps} team={[...water, { ...ground, detailsUnavailable: true }]} />
    );
    expect(screen.queryByText(/weak to Electric/)).toBeNull();
  });

  it('keeps history and sharing available at capacity without offering a random replacement', () => {
    const team = Array.from({ length: 6 }, (_, i) => ({
      ...mockTeam[1],
      id: i + 1,
      name: `fire-${i}`,
    }));
    renderWithProvider(<TeamBuilder {...defaultProps} team={team} />);
    expect(screen.getByText('6/6')).toBeVisible();
    expect(screen.getByText(/6 weak to .*No teammate resists it/)).toBeVisible();
    expect(screen.queryByText(/Slot \d+/)).toBeNull();
    expect(screen.getByRole('button', { name: /Random team/ })).toBeDisabled();
    expect(screen.getByTitle('Redo')).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Share team link' })).toBeEnabled();
  });

  it('renders empty slots', () => {
    renderWithProvider(<TeamBuilder {...defaultProps} />);

    // 6 capacity - 2 members = 4 empty slots
    const emptySlots = screen.getAllByText(/Slot \d+/);
    expect(emptySlots).toHaveLength(4);
  });

  it('calls onRemove when remove button is clicked', () => {
    renderWithProvider(<TeamBuilder {...defaultProps} />);

    // Find remove button for first member
    const removeButtons = screen.getAllByLabelText(/Remove .* from team/i);
    fireEvent.click(removeButtons[0]);
    expect(onRemove).toHaveBeenCalledWith(1);
  });

  it('calls onClear when clear button is clicked', () => {
    renderWithProvider(<TeamBuilder {...defaultProps} />);

    fireEvent.click(screen.getByRole('button', { name: /Clear team/i }));
    expect(onClear).toHaveBeenCalled();
  });

  it('shows analytics when requested', () => {
    renderWithProvider(<TeamBuilder {...defaultProps} />);

    const showDetailsBtn = screen.getByText(/Show Details/i);
    expect(showDetailsBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(showDetailsBtn);
    expect(showDetailsBtn).toHaveAttribute('aria-expanded', 'true');

    expect(screen.getByText('Type Coverage')).toBeInTheDocument();
    // Check for type counts: Grass x1, Poison x1, Fire x1
    const typeCounts = screen.getAllByText(/x1/);
    expect(typeCounts.length).toBeGreaterThan(0);
  });

  it('renders reorder handles for team members', () => {
    renderWithProvider(<TeamBuilder {...defaultProps} />);

    const handles = screen.getAllByTitle('Drag to reorder');
    expect(handles).toHaveLength(2);
    expect(handles[0]).toHaveAttribute('aria-label', expect.stringContaining('Reorder bulbasaur'));
    expect(handles[1]).toHaveAttribute('aria-label', expect.stringContaining('Reorder charmander'));
  });
});
