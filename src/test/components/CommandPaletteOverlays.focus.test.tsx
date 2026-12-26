import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { renderWithProvider } from '../utils';
import AppShell from '../../app/AppShell';
import type { AppController } from '../../app/useAppController';
import MobileTeamSheet from '../../components/team/MobileTeamSheet';

vi.mock('../../components/layout/AppHeader', () => ({ default: () => null }));
vi.mock('../../components/pokemon-detail/EncountersTab', () => ({ default: () => null }));
vi.mock('../../components/walkthrough', () => ({ WalkthroughManager: () => null }));
vi.mock('../../app/AppMain', () => ({
  default: ({ controller }: { controller: AppController }) => (
    <>
      <button onClick={() => controller.handleSelectPokemon(1)}>Inspect</button>
      <button onClick={controller.openDataManagement}>Backups</button>
      <MobileTeamSheet
        team={[
          {
            id: 1,
            name: 'bulbasaur',
            imageUrl: 'img1.png',
            shinyImageUrl: '',
            types: ['grass'],
            flavorText: '',
            stats: [],
            abilities: [],
          },
        ]}
        onRemove={vi.fn()}
        onClear={vi.fn()}
        onSelect={vi.fn()}
        teamCapacity={6}
        theme="light"
      />
    </>
  ),
}));

afterEach(() => {
  window.history.replaceState(null, '', '/');
});

function tryPalette(target: HTMLElement) {
  for (const modifier of ['ctrlKey', 'metaKey']) {
    expect(fireEvent.keyDown(target, { key: 'k', [modifier]: true })).toBe(false);
    expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull();
    expect(target).toHaveFocus();
    expect(document.body.style.overflow).toBe('hidden');
  }
}

it('keeps keyboard ownership in details and restores the invoker before opening the palette', async () => {
  const user = userEvent.setup({ delay: null });
  renderWithProvider(<AppShell />);
  const trigger = screen.getByText('Inspect');
  await user.click(trigger);
  const detail = await screen.findByRole('dialog', {}, { timeout: 4000 });
  const close = within(detail).getByRole('button', { name: 'Close' });
  close.focus();
  tryPalette(close);
  await user.keyboard('{Escape}');
  expect(detail).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
  expect(document.body.style.overflow).toBe('');

  await user.keyboard('{Control>}k{/Control}');
  const palette = screen.getByRole('dialog', { name: 'Command palette' });
  const input = within(palette).getByRole('combobox');
  await user.keyboard('{ArrowLeft}{ArrowRight}');
  expect(input).toHaveFocus();
  expect(document.body.style.overflow).toBe('hidden');
  await user.keyboard('{Escape}');
  expect(trigger).toHaveFocus();
  expect(document.body.style.overflow).toBe('');
  await user.keyboard('{Meta>}k{/Meta}');
  expect(screen.getByRole('dialog', { name: 'Command palette' })).toBeInTheDocument();
  await user.keyboard('{Meta>}k{/Meta}');
  expect(trigger).toHaveFocus();
  expect(document.body.style.overflow).toBe('');
});

it('keeps Tab and Escape in restore confirmation and releases the lock only after Data Management closes', async () => {
  const user = userEvent.setup({ delay: null });
  renderWithProvider(<AppShell />);
  const trigger = screen.getByText('Backups');
  await user.click(trigger);
  const textarea = await screen.findByPlaceholderText('Paste JSON here...', {}, { timeout: 4000 });
  const backup = {
    version: '1.0',
    timestamp: '2024-01-01T00:00:00.000Z',
    theme: 'dark',
    team: [],
    favorites: [],
    savedTeams: [],
  };
  fireEvent.change(textarea, { target: { value: JSON.stringify(backup) } });
  const restore = screen.getByRole('button', { name: 'Restore Backup' });
  await user.click(restore);
  const confirmation = screen.getByRole('alertdialog');
  tryPalette(within(confirmation).getByRole('button', { name: 'Cancel' }));
  within(confirmation).getByRole('button', { name: 'Download current data first' }).focus();
  await user.tab();
  expect(within(confirmation).getByRole('button', { name: 'Confirm Restore' })).toHaveFocus();
  await user.keyboard('{Escape}');
  expect(confirmation).not.toBeInTheDocument();
  expect(restore).toHaveFocus();
  expect(document.body.style.overflow).toBe('hidden');
  await user.keyboard('{Escape}');
  expect(trigger).toHaveFocus();
  expect(document.body.style.overflow).toBe('');
});

it('leaves the team sheet in control until Escape restores its trigger', async () => {
  const user = userEvent.setup({ delay: null });
  renderWithProvider(<AppShell />);
  const trigger = screen.getByRole('button', { name: /Team: 1\/6/i });
  await user.click(trigger);
  const sheet = screen.getByRole('dialog', { name: 'Team Builder' });
  tryPalette(within(sheet).getByRole('heading', { name: 'Team Builder' }));
  await user.keyboard('{Escape}');
  expect(trigger).toHaveFocus();
  expect(document.body.style.overflow).toBe('');
});
