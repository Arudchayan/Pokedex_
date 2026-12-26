import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastContainer from '../../components/shared/ToastContainer';
import { ToastProvider, useToast } from '../../context/ToastContext';

vi.mock('../../context/PokemonContext', () => ({ usePokemonUI: () => ({ theme: 'light' }) }));

function Harness() {
  const { addToast } = useToast();
  return (
    <>
      <button onClick={() => addToast('First', 'success', 1000)}>Save</button>
      <button onClick={() => addToast('Updated', 'info', 2000)}>Update</button>
      <button onClick={() => addToast('Failed', 'error', 1500)}>Fail</button>
      <ToastContainer />
    </>
  );
}

function setup() {
  const view = render(
    <ToastProvider>
      <Harness />
    </ToastProvider>
  );
  const save = screen.getByText('Save');
  save.focus();
  fireEvent.click(save);
  const dismiss = screen.getByRole('button', { name: 'Dismiss notification' });
  return { ...view, save, dismiss };
}

const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

describe('Notification focus', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('resumes only the remaining time and leaves unrelated deadlines alone', () => {
    const { dismiss, save } = setup();
    fireEvent.click(screen.getByText('Fail'));
    advance(600);
    dismiss.focus();
    advance(3000);
    expect(screen.queryByText('Failed')).toBeNull();
    expect(dismiss).toHaveFocus();
    save.focus();
    advance(200);
    dismiss.focus();
    advance(3000);
    const update = screen.getByText('Update');
    update.focus();
    advance(199);
    expect(dismiss).toBeInTheDocument();
    advance(1);
    expect(dismiss).not.toBeInTheDocument();
    expect(update).toHaveFocus();
  });

  it('keeps the focused control across replacement and grants the new duration on blur', () => {
    const { dismiss, save } = setup();
    advance(900);
    dismiss.focus();
    fireEvent.click(screen.getByText('Fail'));
    fireEvent.click(screen.getByText('Update'));
    expect(dismiss).toHaveFocus();
    advance(5000);
    expect(screen.getByRole('alert')).toHaveTextContent('Updated');
    expect(dismiss).toHaveFocus();
    save.focus();
    advance(1999);
    expect(dismiss).toBeInTheDocument();
    advance(1);
    expect(dismiss).not.toBeInTheDocument();
  });

  it.each(['{Escape}', '{Enter}', ' '])('restores the preceding control on %s', async (key) => {
    vi.useRealTimers();
    const user = userEvent.setup({ delay: null });
    const { dismiss } = setup();
    const fail = screen.getByText('Fail');
    fail.focus();
    await user.tab();
    expect(dismiss).toHaveFocus();
    fireEvent.click(screen.getByText('Update'));
    await user.keyboard(key);
    expect(fail).toHaveFocus();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('returns to the page when an earlier notification expires during keyboard navigation', () => {
    const { dismiss } = setup();
    const fail = screen.getByText('Fail');
    fail.focus();
    fireEvent.click(fail);
    dismiss.focus();
    expect(dismiss).toHaveFocus();
    const second = screen.getAllByRole('button', { name: 'Dismiss notification' })[1];
    second.focus();
    expect(second).toHaveFocus();
    advance(3000);
    expect(dismiss).not.toBeInTheDocument();
    expect(second).toHaveFocus();
    fireEvent.click(second, { detail: 0 });
    expect(fail).toHaveFocus();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('leaves pointer focus alone', async () => {
    vi.useRealTimers();
    const user = userEvent.setup({ delay: null });
    const { dismiss, save } = setup();
    const focus = vi.spyOn(save, 'focus');
    await user.click(dismiss);
    expect(save).toHaveFocus();
    expect(focus).not.toHaveBeenCalled();
  });

  it('clears timers on dismissal and unmount', () => {
    const { dismiss, save, unmount } = setup();
    dismiss.focus();
    fireEvent.keyDown(dismiss, { key: 'Escape' });
    advance(0); // Flush jsdom's queued selectionchange events.
    expect(vi.getTimerCount()).toBe(0);
    fireEvent.click(save);
    screen.getByRole('button', { name: 'Dismiss notification' }).focus();
    fireEvent.click(screen.getByText('Fail'));
    advance(0);
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not redirect focus behind an open dialog', () => {
    const { dismiss, save } = setup();
    dismiss.focus();
    screen.getByText('Fail').setAttribute('aria-modal', 'true');
    const focus = vi.spyOn(save, 'focus');
    fireEvent.keyDown(dismiss, { key: 'Escape' });
    expect(dismiss).toHaveFocus();
    fireEvent.click(dismiss);
    expect(focus).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each(['inert', 'hidden', 'disabled'])('skips a now %s focus target', (attribute) => {
    const { dismiss, save } = setup();
    dismiss.focus();
    save.setAttribute(attribute, '');
    const focus = vi.spyOn(save, 'focus');
    fireEvent.keyDown(dismiss, { key: 'Escape' });
    expect(focus).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
