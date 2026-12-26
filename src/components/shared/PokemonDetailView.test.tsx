import { screen, fireEvent } from '@testing-library/react';
import { useState } from 'react';
import userEvent from '@testing-library/user-event';
import { it, expect, vi } from 'vitest';
import { renderWithProvider } from '../../test/utils';
import PokemonDetailView from './PokemonDetailView';

vi.mock('../pokemon-detail/DetailHeader', () => ({
  default: () => (
    <select aria-label="Sprite Style">
      <option>Modern</option>
    </select>
  ),
}));
vi.mock('../pokemon-detail/EncountersTab', () => ({ default: () => null }));

it('keeps focus inside the dialog when a focused direction becomes disabled', async () => {
  const user = userEvent.setup();
  function Details() {
    const [id, setId] = useState(1);
    return (
      <>
        <button>Outside</button>
        <PokemonDetailView
          pokemonId={id}
          onPrevious={id === 2 ? () => setId(1) : undefined}
          onNext={id === 1 ? () => setId(2) : undefined}
          onClose={vi.fn()}
        />
      </>
    );
  }
  renderWithProvider(<Details />);
  await screen.findByLabelText('Sprite Style');
  const previous = screen.getByLabelText('Previous Pokemon');
  const next = screen.getByLabelText('Next Pokemon');
  const close = screen.getByLabelText('Close');
  // jsdom has no layout. Expose the sticky controls to the visibility check.
  for (const button of [previous, next, close]) {
    Object.defineProperty(button, 'checkVisibility', { value: () => true });
  }
  await user.click(next);
  expect(previous).toHaveFocus();
  await user.tab({ shift: true });
  expect(close).toHaveFocus();
  await user.tab({ shift: true });
  expect(previous).toHaveFocus();
  await user.keyboard('{ArrowLeft}');
  expect(next).toHaveFocus();
});

it('focuses Close when neither navigation direction remains available', () => {
  function Details() {
    const [available, setAvailable] = useState(true);
    return (
      <PokemonDetailView
        pokemonId={1}
        onNext={available ? () => setAvailable(false) : undefined}
        onClose={vi.fn()}
      />
    );
  }
  renderWithProvider(<Details />);
  const next = screen.getByLabelText('Next Pokemon');
  next.focus();
  fireEvent.click(next);
  expect(screen.getByLabelText('Close')).toHaveFocus();
});

it('returns to the top when navigating back to a cached species', async () => {
  function Details() {
    const [id, setId] = useState(1);
    return (
      <PokemonDetailView
        pokemonId={id}
        onPrevious={() => setId(1)}
        onNext={() => setId(2)}
        onClose={vi.fn()}
      />
    );
  }
  renderWithProvider(<Details />);
  await screen.findByLabelText('Sprite Style');
  fireEvent.click(screen.getByLabelText('Next Pokemon'));
  await screen.findByLabelText('Sprite Style');
  const panel = screen.getByRole('dialog').firstElementChild!;
  panel.scrollTop = 600;
  fireEvent.click(screen.getByLabelText('Previous Pokemon'));
  expect(screen.getByLabelText('Sprite Style')).toBeInTheDocument();
  expect(panel.scrollTop).toBe(0);
});

it('supports touch navigation and keeps sprite selector arrows native', async () => {
  const user = userEvent.setup();
  const onPrevious = vi.fn(),
    onNext = vi.fn(),
    onClose = vi.fn();
  renderWithProvider(
    <PokemonDetailView pokemonId={1} onPrevious={onPrevious} onNext={onNext} onClose={onClose} />
  );
  const select = await screen.findByLabelText('Sprite Style');
  expect(screen.getByLabelText('Close')).toHaveFocus();
  select.focus();
  for (const key of ['ArrowLeft', 'ArrowRight'])
    expect(fireEvent.keyDown(select, { key })).toBe(true);
  expect(onPrevious).not.toHaveBeenCalled();
  expect(onNext).not.toHaveBeenCalled();
  for (const label of ['Previous Pokemon', 'Next Pokemon', 'Close'])
    await user.pointer({ keys: '[TouchA]', target: screen.getByLabelText(label) });
  expect(onPrevious).toHaveBeenCalledTimes(1);
  expect(onNext).toHaveBeenCalledTimes(1);
  expect(onClose).toHaveBeenCalledTimes(1);
  screen.getByLabelText('Close').focus();
  await user.keyboard('{ArrowLeft}{ArrowRight}');
  expect(onPrevious).toHaveBeenCalledTimes(2);
  expect(onNext).toHaveBeenCalledTimes(2);
});
