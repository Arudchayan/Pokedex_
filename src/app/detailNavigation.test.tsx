import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { MAX_POKEMON_ID } from '../constants';
import { usePokemonDetailSharer } from '../hooks/usePokemonDetailSharer';
import { renderWithProvider } from '../test/utils';
import AppModals from './AppModals';
import { useAppController } from './useAppController';

vi.mock('../components/pokemon-detail/EncountersTab', () => ({ default: () => null }));

function Details() {
  const controller = useAppController();
  usePokemonDetailSharer({
    selectedPokemonId: controller.selectedPokemonId,
    onSelect: controller.handleSelectPokemon,
  });
  return <AppModals controller={controller} />;
}

afterEach(() => window.history.replaceState(null, '', '/'));

const selected = () => new URLSearchParams(window.location.search).get('pokemon');

it('follows result order until an evolution leads outside the results', async () => {
  const user = userEvent.setup();
  window.history.replaceState(null, '', '/?pokemon=1');
  renderWithProvider(<Details />);
  await screen.findByText('Current results');
  const previous = screen.getByLabelText('Previous Pokemon');
  const next = screen.getByLabelText('Next Pokemon');
  expect(previous).toBeDisabled();
  await user.pointer({ keys: '[TouchA]', target: next });
  expect(selected()).toBe('4');
  expect(next).toBeDisabled();
  await user.keyboard('{ArrowRight}');
  expect(selected()).toBe('4');
  await user.keyboard('{ArrowLeft}');
  await user.click(await screen.findByText('ivysaur'));
  expect(selected()).toBe('2');
  expect(screen.getByText('National Dex')).toBeVisible();
  await user.keyboard('{ArrowLeft}');
  expect(selected()).toBe('1');
  expect(previous).toBeDisabled();
  await user.keyboard('{ArrowRight}');
  expect(selected()).toBe('2');
});

it('bounds an out-of-results deep link for touch and keyboard', async () => {
  const user = userEvent.setup();
  window.history.replaceState(null, '', `/?pokemon=${MAX_POKEMON_ID}`);
  renderWithProvider(<Details />);
  await screen.findByText('National Dex');
  const next = screen.getByLabelText('Next Pokemon');
  expect(next).toBeDisabled();
  await user.pointer({ keys: '[TouchA]', target: next });
  expect(fireEvent.keyDown(document, { key: 'ArrowRight' })).toBe(true);
  expect(selected()).toBe(String(MAX_POKEMON_ID));
  await user.keyboard('{ArrowLeft}');
  expect(selected()).toBe(String(MAX_POKEMON_ID - 1));
  expect(next).toBeEnabled();
  await user.pointer({ keys: '[TouchA]', target: next });
  expect(selected()).toBe(String(MAX_POKEMON_ID));
  expect(next).toBeDisabled();
});
