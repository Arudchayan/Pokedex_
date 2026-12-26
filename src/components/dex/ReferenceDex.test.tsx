import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import AbilityDex from './AbilityDex';
import ItemDex from './ItemDex';
import MoveDex from './MoveDex';
import * as api from '../../services/pokeapiService';

const entries = Array.from({ length: 123 }, (_, index) => {
  const name = `entry-${index + 1}`;
  const type = index >= 52 ? 'water' : 'fire';
  return {
    name,
    type,
    typeLower: type,
    nameLower: name.replace('-', ' '),
    category: index >= 52 ? 'held-items' : 'medicine',
    sprite: 'item.png',
    effect: 'Effect',
    pp: 10,
    power: 50,
    accuracy: 90,
    damageClass: 'physical',
  };
});

it('retains the search when an item request fails and is retried', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const request = vi.spyOn(api, 'fetchItemDex').mockRejectedValueOnce(new Error('Offline'));
  try {
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={client}>
        <ItemDex onClose={vi.fn()} />
      </QueryClientProvider>
    );
    const input = screen.getByLabelText('Search items');
    await user.type(input, 'entry-123');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Unable to load items');
    request.mockResolvedValueOnce(entries);
    await user.click(within(alert).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('entry 123')).toBeVisible();
    expect(input).toHaveValue('entry-123');
    expect(screen.getByRole('status')).toHaveTextContent('1–1 of 1 items');
    expect(request).toHaveBeenCalledTimes(2);
  } finally {
    request.mockRestore();
    client.clear();
  }
});

it.each([
  { Dex: AbilityDex, key: 'abilityDex', noun: 'abilities', filter: 'ENTRY-1', count: 35, first: 1 },
  { Dex: ItemDex, key: 'itemDex', noun: 'items', filter: 'Held Items', count: 71, first: 53 },
  { Dex: MoveDex, key: 'moveDex', noun: 'moves', filter: 'WATER', count: 71, first: 53 },
])(
  'bounds $noun, navigates by keyboard and searches all pages',
  async ({ Dex, key, noun, filter, count, first }) => {
    const client = new QueryClient();
    client.setQueryData([key], entries);
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={client}>
        <Dex onClose={vi.fn()} />
      </QueryClientProvider>
    );
    const results = screen.getByRole('region', { name: /results/ });
    const button = (name: string) => screen.getByRole('button', { name });
    const rows = () => within(results).getAllByText(/^entry \d+$/);
    expect(rows()).toHaveLength(50);
    expect(button('First')).toBeDisabled();
    expect(button('Previous')).toBeDisabled();
    results.scrollTop = 200;
    fireEvent.scroll(results);
    expect(rows()).toHaveLength(50);
    button('Next').focus();
    await user.keyboard('{Enter}');
    expect(results).toHaveFocus();
    expect(results.scrollTop).toBe(0);
    expect(rows()[0]).toHaveTextContent('entry 51');
    await user.click(button('Last'));
    expect(rows()).toHaveLength(23);
    expect(screen.getByRole('status')).toHaveTextContent(`101–123 of 123 ${noun}`);
    expect(button('Last')).toBeDisabled();
    expect(button('Next')).toBeDisabled();
    await user.click(button('Previous'));
    await user.click(button('First'));
    expect(rows()[0]).toHaveTextContent('entry 1');
    await user.click(button('Next'));

    const search = screen.getByLabelText(`Search ${noun}`);
    const change = (value: string) => fireEvent.change(search, { target: { value } });
    change(filter);
    expect(screen.getByRole('status')).toHaveTextContent(
      `1–${Math.min(count, 50)} of ${count} ${noun}`
    );
    expect(rows()[0]).toHaveTextContent(`entry ${first}`);
    change('ENTRY-123');
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent('entry 123');
    change('absent');
    expect(screen.getByRole('status')).toHaveTextContent(`0 ${noun}`);
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    change('');
    await user.click(button('Last'));
    client.setQueryData([key], entries.slice(0, 60));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(`51–60 of 60 ${noun}`)
    );
    expect(rows()).toHaveLength(10);
  }
);
