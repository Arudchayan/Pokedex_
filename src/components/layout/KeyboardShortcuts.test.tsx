import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import KeyboardShortcuts from './KeyboardShortcuts';

vi.mock('../../context/PokemonContext', () => ({ usePokemon: () => ({ theme: 'light' }) }));

const paletteProps = { isPaletteOpen: false, onTogglePalette: vi.fn(), appModalOpen: false };

it('opens named help with Shift+/, traps Tab and restores focus on Escape', async () => {
  const user = userEvent.setup();
  const random = vi.fn();
  render(
    <>
      <button>Start</button>
      <KeyboardShortcuts {...paletteProps} onRandom={random} />
    </>
  );
  const start = screen.getByText('Start');
  start.focus();
  fireEvent.keyDown(start, { key: '?', code: 'Slash', shiftKey: true });
  expect(screen.getByRole('dialog', { name: 'Keyboard Shortcuts' })).toHaveAttribute(
    'aria-modal',
    'true'
  );
  const close = screen.getByRole('button', { name: 'Close' });
  expect(close).toHaveFocus();
  await user.tab();
  expect(screen.getByRole('switch', { name: 'Global character shortcuts' })).toHaveFocus();
  await user.tab();
  expect(close).toHaveFocus();
  fireEvent.keyDown(close, { key: 'R', shiftKey: true });
  expect(random).not.toHaveBeenCalled();
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(start).toHaveFocus();
});

it('leaves editing, browser shortcuts and open dialogs alone', () => {
  const random = vi.fn();
  const { container } = render(
    <>
      <KeyboardShortcuts {...paletteProps} onRandom={random} />
      <input />
      <textarea />
      <select />
      <div contentEditable />
      <div role="dialog" aria-hidden="true" />
    </>
  );
  const shortcut = { key: 'R', shiftKey: true };
  for (const field of container.querySelectorAll('input,textarea,select,[contenteditable]')) {
    expect(fireEvent.keyDown(field, { key: 'k', ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(field, shortcut)).toBe(true);
    expect(fireEvent.keyDown(field, { key: '?', shiftKey: true })).toBe(true);
  }
  for (const modifier of ['ctrlKey', 'metaKey', 'altKey', 'isComposing', 'repeat']) {
    expect(fireEvent.keyDown(window, { ...shortcut, [modifier]: true })).toBe(true);
  }
  expect(random).not.toHaveBeenCalled();
  expect(paletteProps.onTogglePalette).not.toHaveBeenCalled();
  fireEvent.keyDown(window, shortcut);
  expect(random).toHaveBeenCalledTimes(1);
  container.querySelector('[role="dialog"]')!.removeAttribute('aria-hidden');
  expect(fireEvent.keyDown(window, { key: '?', shiftKey: true })).toBe(true);
  expect(fireEvent.keyDown(window, shortcut)).toBe(true);
  expect(random).toHaveBeenCalledTimes(1);
});
