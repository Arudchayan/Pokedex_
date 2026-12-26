import { screen, fireEvent } from '@testing-library/react';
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
