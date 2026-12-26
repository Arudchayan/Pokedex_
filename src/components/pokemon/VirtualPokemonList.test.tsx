import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import VirtualPokemonList from './VirtualPokemonList';

const pokemonList = ['bulbasaur', 'ivysaur', 'venusaur'].map((name, i) => ({
  name,
  id: i + 1,
  types: ['grass', 'poison'],
  imageUrl: `normal${i}.png`,
  shinyImageUrl: `shiny${i}.png`,
  stats: ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed'].map(
    (name, index) => ({ name, value: 40 + index })
  ),
}));

function setup(viewMode: 'grid' | 'list', isPaginationEnabled = true) {
  const actions = {
    onSelect: vi.fn(),
    onToggleFavorite: vi.fn(),
    onAddToTeam: vi.fn(),
    onRemoveFromTeam: vi.fn(),
    onAddToComparison: vi.fn(),
  };
  render(
    <VirtualPokemonList
      {...actions}
      viewMode={viewMode}
      pokemonList={pokemonList}
      teamIds={new Set()}
      teamIsFull={false}
      favorites={new Set()}
      comparisonList={[]}
      MAX_COMPARISON={4}
      theme="light"
      isShiny
      isPaginationEnabled={isPaginationEnabled}
      gridColumnsOverride={2}
    />
  );
  return actions;
}

it.each(['grid', 'list'] as const)(
  'keeps %s actions independent during keyboard and touch input',
  async (mode) => {
    const user = userEvent.setup();
    const actions = setup(mode);
    const details = screen.getByLabelText('View details for bulbasaur');
    expect(details.tagName).toBe('BUTTON');
    expect(details.querySelector('button')).toBeNull();
    details.focus();
    await user.tab();
    await user.keyboard('{Enter}{ArrowRight}');
    expect(actions.onToggleFavorite).toHaveBeenCalledWith(1);
    expect(screen.getByLabelText('Add bulbasaur to favorites')).toHaveFocus();
    await user.tab();
    await user.keyboard(' ');
    expect(actions.onAddToTeam).toHaveBeenCalledWith(pokemonList[0]);
    await user.pointer({
      keys: '[TouchA]',
      target: screen.getByLabelText('Add bulbasaur to comparison'),
    });
    expect(actions.onAddToComparison).toHaveBeenCalledWith(pokemonList[0]);
    expect(actions.onSelect).not.toHaveBeenCalled();
    details.focus();
    await user.keyboard('{ArrowDown}');
    expect(
      screen.getByLabelText(`View details for ${mode === 'grid' ? 'venusaur' : 'ivysaur'}`)
    ).toHaveFocus();
    await user.keyboard('{Home}{Enter}');
    expect(actions.onSelect).toHaveBeenCalledWith(1);
    expect(screen.getByAltText('bulbasaur')).toHaveAttribute('src', 'shiny0.png');
    if (mode === 'list') expect(screen.getAllByRole('definition')).toHaveLength(18);
  }
);

it('leaves focus on a virtualized action after the old refocus delay', () => {
  vi.useFakeTimers();
  try {
    setup('grid', false);
    const favorite = screen.getByLabelText('Add bulbasaur to favorites');
    favorite.focus();
    vi.advanceTimersByTime(100);
    expect(favorite).toHaveFocus();
    const dataTransfer = { setData: vi.fn(), effectAllowed: '' };
    fireEvent.dragStart(screen.getByLabelText('Drag bulbasaur to team'), { dataTransfer });
    expect(dataTransfer.setData).toHaveBeenCalledWith(
      'application/x-pokedex-pokemon',
      JSON.stringify(pokemonList[0])
    );
  } finally {
    vi.useRealTimers();
  }
});
