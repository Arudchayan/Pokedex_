import React from 'react';
import { render, renderHook, screen, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ToastProvider, useToast } from '../../context/ToastContext';

// Test Component to expose hook
const TestComponent = () => {
  const { addToast, removeToast, toasts } = useToast();
  return (
    <div>
      <div data-testid="toast-count">{toasts.length}</div>
      {toasts.map((t) => (
        <div key={t.id} data-testid="toast-message">
          {t.message}
        </div>
      ))}
      <button onClick={() => addToast('Test Message', 'success', 1000)}>Add Toast</button>
      <button onClick={() => toasts.length > 0 && removeToast(toasts[0].id)}>Remove First</button>
    </div>
  );
};

describe('ToastContext', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps the latest action ahead of achievements and resets only its deadline', () => {
    const { result } = renderHook(useToast, { wrapper: ToastProvider });
    const { addToast } = result.current;
    act(() => {
      addToast('Warning', 'warning', 1500);
      addToast('Error', 'error', 2000);
      addToast('Persistent', 'success', 0);
      addToast('First unlock', 'achievement');
      addToast('Second unlock', 'achievement');
    });
    const messages = () => result.current.toasts.map((toast) => toast.message);
    expect(messages()).toEqual(['Warning', 'Error', 'Persistent', 'Second unlock']);
    act(() => addToast('Added', 'success', 1000));
    act(() => vi.advanceTimersByTime(900));
    act(() => {
      addToast('Removed', 'info', 1000);
      addToast('Third unlock', 'achievement');
    });
    expect(messages()).toEqual(['Warning', 'Error', 'Persistent', 'Removed']);
    act(() => vi.advanceTimersByTime(600));
    expect(messages()).toEqual(['Error', 'Persistent', 'Removed']);
    act(() => vi.advanceTimersByTime(400));
    expect(messages()).toEqual(['Error', 'Persistent']);
    act(() => vi.advanceTimersByTime(3000));
    expect(messages()).toEqual(['Persistent']);
  });

  it('provides toast context', () => {
    render(
      <ToastProvider>
        <TestComponent />
      </ToastProvider>
    );
    expect(screen.getByTestId('toast-count')).toHaveTextContent('0');
  });

  it('adds a toast', () => {
    render(
      <ToastProvider>
        <TestComponent />
      </ToastProvider>
    );

    act(() => {
      screen.getByText('Add Toast').click();
    });

    expect(screen.getByTestId('toast-count')).toHaveTextContent('1');
    expect(screen.getByText('Test Message')).toBeInTheDocument();
  });

  it('removes a toast manually', () => {
    render(
      <ToastProvider>
        <TestComponent />
      </ToastProvider>
    );

    act(() => {
      screen.getByText('Add Toast').click();
    });

    expect(screen.getByTestId('toast-count')).toHaveTextContent('1');

    act(() => {
      screen.getByText('Remove First').click();
    });

    expect(screen.getByTestId('toast-count')).toHaveTextContent('0');
  });

  it('auto-dismisses toast after duration', async () => {
    render(
      <ToastProvider>
        <TestComponent />
      </ToastProvider>
    );

    act(() => {
      screen.getByText('Add Toast').click();
    });

    expect(screen.getByTestId('toast-count')).toHaveTextContent('1');

    // Fast-forward time
    act(() => {
      vi.advanceTimersByTime(1100);
    });

    expect(screen.getByTestId('toast-count')).toHaveTextContent('0');
  });
});
