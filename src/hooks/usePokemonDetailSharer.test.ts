import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { usePokemonDetailSharer } from './usePokemonDetailSharer';

describe('usePokemonDetailSharer', () => {
  const originalUrl = window.location.href;
  const originalState = window.history.state;

  afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState(originalState, '', originalUrl);
  });

  it('hydrates selection from ?pokemon= on mount', () => {
    window.history.replaceState(null, '', '/?pokemon=25');
    const onSelect = vi.fn();

    renderHook(() => usePokemonDetailSharer({ selectedPokemonId: null, onSelect }));

    expect(onSelect).toHaveBeenCalledWith(25);
  });

  it('ignores invalid pokemon query values', () => {
    window.history.replaceState(null, '', '/?pokemon=abc');
    const onSelect = vi.fn();

    renderHook(() => usePokemonDetailSharer({ selectedPokemonId: null, onSelect }));

    expect(onSelect).not.toHaveBeenCalled();
  });

  it('ignores pokemon query values outside the National Dex range', () => {
    window.history.replaceState(null, '', '/?pokemon=1026');
    const onSelect = vi.fn();

    renderHook(() => usePokemonDetailSharer({ selectedPokemonId: null, onSelect }));

    expect(onSelect).not.toHaveBeenCalled();
  });

  it('does not strip ?pokemon while waiting for selection after hydrate', () => {
    window.history.replaceState(null, '', '/?pokemon=25&compare=1');
    vi.spyOn(window.history, 'replaceState');
    const onSelect = vi.fn();

    renderHook(() => usePokemonDetailSharer({ selectedPokemonId: null, onSelect }));

    expect(onSelect).toHaveBeenCalledWith(25);
    expect(window.location.search).toContain('pokemon=25');
    expect(window.location.search).toContain('compare=1');
    expect(window.history.replaceState).not.toHaveBeenCalled();
  });

  it('writes ?pokemon= when selection changes after hydrate', () => {
    window.history.replaceState(null, '', '/');
    vi.spyOn(window.history, 'replaceState');
    const onSelect = vi.fn();

    const { rerender } = renderHook(
      ({ selectedPokemonId }) => usePokemonDetailSharer({ selectedPokemonId, onSelect }),
      { initialProps: { selectedPokemonId: null as number | null } }
    );

    act(() => {
      rerender({ selectedPokemonId: 6 });
    });

    expect(window.history.replaceState).toHaveBeenCalled();
    expect(window.location.search).toContain('pokemon=6');
  });

  it('preserves pending consent and unrelated navigation state on detail open and close', () => {
    const path = '/dex?team=2&extra=x';
    window.history.replaceState(null, '', `${path}#pending`);
    const onSelect = vi.fn();
    const { rerender } = renderHook(
      ({ selectedPokemonId }) => usePokemonDetailSharer({ selectedPokemonId, onSelect }),
      { initialProps: { selectedPokemonId: null as number | null } }
    );

    const state = { pendingTeamConsent: true, page: 3 };
    window.history.replaceState(state, '');
    rerender({ selectedPokemonId: 1 });
    expect(window.location.href).toBe(`${window.location.origin}${path}&pokemon=1#pending`);
    expect(window.history.state).toEqual(state);

    rerender({ selectedPokemonId: null });
    expect(window.location.href).toBe(`${window.location.origin}${path}#pending`);
    expect(window.history.state).toEqual(state);
  });

  it('removes pokemon param when detail closes', () => {
    window.history.replaceState(null, '', '/?pokemon=6&compare=1');
    const onSelect = vi.fn();

    const { rerender } = renderHook(
      ({ selectedPokemonId }) => usePokemonDetailSharer({ selectedPokemonId, onSelect }),
      { initialProps: { selectedPokemonId: 6 as number | null } }
    );

    act(() => {
      rerender({ selectedPokemonId: null });
    });

    expect(window.location.search).not.toContain('pokemon=');
    expect(window.location.search).toContain('compare=1');
  });
});
