import { fireEvent, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { usePokemonStore } from '../../store/usePokemonStore';
import { renderWithProvider, setPokeapiServiceMock } from '../../test/utils';
import TeamExportModal from './TeamExportModal';

it('keeps the import draft open and reports a conflict instead of success', async () => {
  setPokeapiServiceMock();
  const onClose = vi.fn();
  const { unmount } = renderWithProvider(<TeamExportModal isOpen onClose={onClose} team={[]} />);
  await waitFor(() =>
    expect(usePokemonStore.getState().masterPokemonList.length).toBeGreaterThan(0)
  );
  fireEvent.click(screen.getByRole('button', { name: 'Import' }));
  const input = screen.getByRole('textbox');
  fireEvent.change(input, { target: { value: 'Bulbasaur' } });
  const before = localStorage.getItem('pokedex-storage');
  localStorage.setItem('pokedex-storage', JSON.stringify({ version: 1, state: { team: [4] } }));
  fireEvent.click(screen.getByRole('button', { name: 'Import Team' }));
  expect(input).toHaveAccessibleDescription(/another tab changed/i);
  expect(input).toHaveValue('Bulbasaur');
  expect(screen.queryByText(/successfully imported/i)).toBeNull();
  expect(onClose).not.toHaveBeenCalled();
  unmount();
  if (before === null) localStorage.removeItem('pokedex-storage');
  else localStorage.setItem('pokedex-storage', before);
  await usePokemonStore.persist.rehydrate();
});

it('keeps an oversized Showdown set editable and leaves the current team untouched', async () => {
  setPokeapiServiceMock();
  const onClose = vi.fn();
  renderWithProvider(<TeamExportModal isOpen onClose={onClose} team={[]} />);
  await waitFor(() =>
    expect(usePokemonStore.getState().masterPokemonList.length).toBeGreaterThan(0)
  );
  const previous = usePokemonStore.getState().team;
  fireEvent.click(screen.getByRole('button', { name: 'Import' }));
  const text = 'Bulbasaur\n- Tackle\n- Growl\n- Vine Whip\n- Rest\n- Protect';
  const input = screen.getByRole('textbox');
  fireEvent.change(input, { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Import Team' }));
  expect(screen.getByRole('alert')).toHaveTextContent(/more than four moves/i);
  expect(input).toHaveValue(text);
  expect(usePokemonStore.getState().team).toBe(previous);
  expect(onClose).not.toHaveBeenCalled();
});
