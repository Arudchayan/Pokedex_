import { describe, it, expect, vi } from 'vitest';
import { act, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProvider } from '../../test/utils';
import PokemonCard from './PokemonCard';
import { PokemonListItem } from '../../types';

// Mock SoundService
vi.mock('../../services/soundService', () => ({
  playPokemonCry: vi.fn(),
  isAudioEnabled: () => false,
}));

describe('PokemonCard', () => {
  const mockPokemon: PokemonListItem = {
    id: 25,
    name: 'pikachu',
    imageUrl: 'pikachu.png',
    shinyImageUrl: 'pikachu-shiny.png',
    types: ['electric'],
    flavorText: 'Pika Pika',
  };

  const onSelect = vi.fn();
  const onAddToTeam = vi.fn();
  const onToggleFavorite = vi.fn();

  it('shows the selected base stat and only totals complete stat sets', () => {
    const stats = [
      { name: 'hp', value: 35 },
      { name: 'attack', value: 55 },
      { name: 'defense', value: 40 },
      { name: 'special-attack', value: 50 },
      { name: 'special-defense', value: 50 },
      { name: 'speed', value: 90 },
    ];
    const props = { pokemon: { ...mockPokemon, stats }, onSelect, theme: 'light' };
    const view = renderWithProvider(<PokemonCard {...props} />);
    expect(screen.getByTitle('Base stat total')).toHaveTextContent('320');
    view.rerender(<PokemonCard {...props} sortBy="speed" />);
    expect(screen.getByTitle('Base speed')).toHaveTextContent('90');
    expect(screen.queryByTitle('Base stat total')).toBeNull();
    view.rerender(
      <PokemonCard {...props} pokemon={{ ...mockPokemon, stats: stats.slice(0, 5) }} />
    );
    expect(screen.queryByTitle('Base stat total')).toBeNull();
  });

  it('uses the small shiny sprite on limited data and falls back if it is unavailable', () => {
    const base = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/';
    const official = `${base}other/official-artwork/shiny/25.png`;
    renderWithProvider(
      <PokemonCard
        pokemon={{ ...mockPokemon, shinyImageUrl: official }}
        onSelect={onSelect}
        theme="dark"
        isShiny
        reducedData
      />
    );
    const image = screen.getByAltText('pikachu');
    expect(image).toHaveAttribute('src', `${base}shiny/25.png`);
    fireEvent.error(image);
    expect(image).toHaveAttribute('src', official);
  });

  it('uses a local thumbnail in the grid and falls back to the compact sprite', () => {
    const base = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/';
    renderWithProvider(
      <PokemonCard
        pokemon={{ ...mockPokemon, imageUrl: base + '25.png' }}
        onSelect={onSelect}
        theme="light"
      />
    );
    const image = screen.getByAltText('pikachu');
    expect(image).toHaveAttribute('src', '/sprites/pokemon/official-artwork/v1/25.webp');
    fireEvent.error(image);
    expect(image).toHaveAttribute('src', base + '25.png');
  });

  it('retains a custom image on limited data', () => {
    renderWithProvider(
      <PokemonCard pokemon={mockPokemon} onSelect={onSelect} theme="light" reducedData />
    );
    expect(screen.getByAltText('pikachu')).toHaveAttribute('src', 'pikachu.png');
  });

  it('only previews shiny artwork for a hovering pointer, including on hybrid devices', () => {
    renderWithProvider(<PokemonCard pokemon={mockPokemon} onSelect={onSelect} theme="light" />);
    const image = screen.getByAltText('pikachu');
    const media = vi.fn();
    vi.stubGlobal('matchMedia', media);
    vi.useFakeTimers();
    try {
      media.mockReturnValue({ matches: false } as MediaQueryList);
      fireEvent.pointerEnter(image, { pointerType: 'mouse' });
      act(() => vi.advanceTimersByTime(200));
      expect(image).toHaveAttribute('src', 'pikachu.png');
      media.mockReturnValue({ matches: true } as MediaQueryList);
      fireEvent.pointerEnter(image, { pointerType: 'touch' });
      fireEvent.mouseEnter(image);
      act(() => vi.advanceTimersByTime(200));
      expect(image).toHaveAttribute('src', 'pikachu.png');
      fireEvent.pointerEnter(image, { pointerType: 'mouse' });
      act(() => vi.advanceTimersByTime(150));
      expect(image).toHaveAttribute('src', 'pikachu.png');
      fireEvent.pointerLeave(image, { pointerType: 'mouse' });
      act(() => vi.advanceTimersByTime(200));
      expect(image).toHaveAttribute('src', 'pikachu.png');
      fireEvent.pointerEnter(image, { pointerType: 'mouse' });
      act(() => vi.advanceTimersByTime(175));
      expect(image).toHaveAttribute('src', 'pikachu-shiny.png');
      fireEvent.pointerLeave(image, { pointerType: 'mouse' });
      expect(image).toHaveAttribute('src', 'pikachu.png');
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it('renders pokemon info correctly', () => {
    renderWithProvider(
      <PokemonCard
        pokemon={mockPokemon}
        onSelect={onSelect}
        onAddToTeam={onAddToTeam}
        onToggleFavorite={onToggleFavorite}
        theme="light"
        isShiny={false}
      />
    );

    expect(screen.getByRole('heading', { name: /pikachu/i })).toBeInTheDocument();
    expect(screen.getByText('#0025')).toBeInTheDocument();
    expect(screen.getByText('electric')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'pikachu' })).toHaveAttribute('src', 'pikachu.png');

    // Accessibility check
    const card = screen.getByRole('button', { name: /view details for pikachu/i });
    expect(card).toBeInTheDocument();
  });

  it('calls onSelect when clicked or via keyboard', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    renderWithProvider(
      <PokemonCard pokemon={mockPokemon} onSelect={onSelect} theme="light" isShiny={false} />
    );

    const card = screen.getByRole('button', { name: /view details for pikachu/i });

    // Click
    await user.click(card);
    expect(onSelect).toHaveBeenCalledWith(25);

    // Keyboard Enter
    await user.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledTimes(2);

    // Keyboard Space
    await user.keyboard(' ');
    expect(onSelect).toHaveBeenCalledTimes(3);
  });

  it('handles add to team interaction', () => {
    renderWithProvider(
      <PokemonCard
        pokemon={mockPokemon}
        onSelect={onSelect}
        onAddToTeam={onAddToTeam}
        isInTeam={false}
        theme="light"
        isShiny={false}
      />
    );

    const addButton = screen.getByRole('button', { name: /add to team/i });
    fireEvent.click(addButton);
    expect(onAddToTeam).toHaveBeenCalledWith(mockPokemon);

    expect(onSelect).not.toHaveBeenCalled();
  });

  it('shows remove button when in team', () => {
    const onRemove = vi.fn();
    renderWithProvider(
      <PokemonCard
        pokemon={mockPokemon}
        onSelect={onSelect}
        onAddToTeam={onAddToTeam}
        onRemoveFromTeam={onRemove}
        isInTeam={true}
        theme="light"
        isShiny={false}
      />
    );

    const removeButton = screen.getByRole('button', { name: /remove/i });
    expect(removeButton).toBeInTheDocument();
    fireEvent.click(removeButton);
    expect(onRemove).toHaveBeenCalledWith(25);
  });

  it('toggles favorite', () => {
    renderWithProvider(
      <PokemonCard
        pokemon={mockPokemon}
        onSelect={onSelect}
        onToggleFavorite={onToggleFavorite}
        isFavorite={false}
        theme="light"
        isShiny={false}
      />
    );

    // Should find by accessibility label now
    const favButton = screen.getByRole('button', { name: /add pikachu to favorites/i });
    fireEvent.click(favButton);
    expect(onToggleFavorite).toHaveBeenCalledWith(25);
  });
});
