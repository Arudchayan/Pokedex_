import React from 'react';
import { fireEvent, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import DataManagement from '../../components/shared/DataManagement';
import { usePokemonStore } from '../../store/usePokemonStore';
import { buildPersistenceData } from '../../utils/persistenceSchema';
import { renderWithProvider } from '../utils';

it('publishes all restored team members and favorites in one update', () => {
  const favorites = Array.from({ length: 50 }, (_, i) => i + 1);
  const team = [1, 4, 7].map((id) => ({
    id,
    name: `Pokemon ${id}`,
    imageUrl: '',
    shinyImageUrl: '',
    types: [],
    abilities: [],
    stats: [],
    flavorText: '',
  }));
  const backup = buildPersistenceData({ team, favorites, theme: 'dark' });
  renderWithProvider(<DataManagement onClose={() => {}} />);
  fireEvent.change(screen.getByPlaceholderText('Paste JSON here...'), {
    target: { value: JSON.stringify(backup) },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Restore Backup' }));
  const updates: { team: number[]; favorites: number[] }[] = [];
  const unsubscribe = usePokemonStore.subscribe((state, previous) => {
    if (state.team !== previous.team || state.favorites !== previous.favorites) {
      updates.push({ team: state.team, favorites: [...state.favorites] });
    }
  });
  try {
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Restore' }));
    expect(updates).toEqual([{ team: [1, 4, 7], favorites }]);
  } finally {
    unsubscribe();
  }
});
