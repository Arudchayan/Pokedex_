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

function setup(viewMode: 'grid' | 'list', isPaginationEnabled = true, entries = pokemonList) {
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
      pokemonList={entries}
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
      target: screen.getByLabelText('Compare bulbasaur'),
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

it.each([
  ['grid', true, 2, 2],
  ['grid', false, 2, 2],
  ['list', true, 3, 1],
  ['list', false, 3, 1],
] as const)('exposes rows and cells in %s with pagination=%s', (mode, paginated, rows, columns) => {
  setup(mode, paginated);
  const grid = screen.getByRole('grid');
  expect(grid).toHaveAttribute('aria-rowcount', String(rows));
  expect(grid).toHaveAttribute('aria-colcount', String(columns));
  expect(screen.getAllByRole('row')).toHaveLength(rows);
  const cells = screen.getAllByRole('gridcell');
  expect(cells).toHaveLength(pokemonList.length);
  cells.forEach((cell, index) => {
    expect(cell.parentElement).toHaveAttribute('role', 'row');
    expect(cell.parentElement).toHaveAttribute(
      'aria-rowindex',
      String(Math.floor(index / columns) + 1)
    );
    expect(cell.parentElement?.parentElement).toBe(grid);
  });
  expect(grid.querySelector('div[aria-label]:not([role])')).toBeNull();
});

it('defers End and Home focus until the destination row mounts', () => {
  const entries = Array.from({ length: 400 }, (_, i) => ({
    ...pokemonList[0],
    id: i + 1,
    name: `species-${i + 1}`,
  }));
  const rowHeight = 274;
  const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(rowHeight);
  const scrollHeight = vi
    .spyOn(document.documentElement, 'scrollHeight', 'get')
    // Unmounted rows contribute the virtualizer's estimate, while the mounted
    // rows use the measured fixture height. Match the actual scroll surface.
    .mockImplementation(() => {
      const grid = document.querySelector<HTMLElement>('[role="grid"]');
      return Number.parseFloat(grid?.style.height || '0');
    });
  // JSDOM has no layout or scrolling. Deliver each requested scroll separately.
  const scrollTo = vi.fn<(options: ScrollToOptions) => void>();
  vi.stubGlobal('scrollTo', scrollTo);
  const deliverScroll = () => {
    const [options] = scrollTo.mock.calls.at(-1)!;
    vi.stubGlobal('scrollY', options.top);
    fireEvent.scroll(window);
  };
  try {
    setup('grid', false, entries);
    const grid = screen.getByRole('grid');
    const first = 'View details for species-1';
    const last = 'View details for species-400';
    screen.getByLabelText(first).focus();
    for (const [key, from, to] of [
      ['End', first, last],
      ['Home', last, first],
    ]) {
      expect(screen.queryByLabelText(to)).toBeNull();
      fireEvent.keyDown(screen.getByLabelText(from), { key });
      expect(grid).toHaveFocus();
      deliverScroll();
      expect(screen.getByLabelText(to)).toHaveFocus();
      expect(screen.queryByLabelText(from)).toBeNull();
    }
  } finally {
    height.mockRestore();
    scrollHeight.mockRestore();
    vi.unstubAllGlobals();
  }
});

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
