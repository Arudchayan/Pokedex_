import { screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import TrainerCard from '../../components/team/TrainerCard';
import { renderWithProvider } from '../utils';
import { drawTrainerCard, loadSprite } from '../../components/team/trainerPrint';

vi.mock('../../components/team/trainerPrint', async (original) => {
  const actual = await original<typeof import('../../components/team/trainerPrint')>();
  return { ...actual, drawTrainerCard: vi.fn() };
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('TrainerCard', () => {
  it('sanitizes dangerous input in Trainer Name', async () => {
    const onClose = vi.fn();
    renderWithProvider(<TrainerCard onClose={onClose} />);

    // Initial render
    expect(screen.getByDisplayValue('Trainer')).toBeInTheDocument();

    const input = screen.getByRole('textbox', { name: 'Trainer Name' });

    // Type a dangerous string
    fireEvent.change(input, { target: { value: 'Hacker<script>' } });

    // Expect the input value to be sanitized (stripped of < and >)
    // sanitizeString strips < > " \ `
    expect(input).toHaveValue('Hackerscript');
    await waitFor(() => expect(screen.getByRole('img', { name: /Hackerscript/ })).toBeVisible());
  });

  it('limits input length attribute', async () => {
    const onClose = vi.fn();
    renderWithProvider(<TrainerCard onClose={onClose} />);

    const input = screen.getByDisplayValue('Trainer');
    expect(input).toHaveAttribute('maxLength', '12');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Download Image' })).toBeEnabled()
    );
  });
  it('explains drawing failure and prevents a blank download', async () => {
    vi.mocked(drawTrainerCard).mockImplementationOnce(() => {
      throw new Error('no canvas');
    });
    renderWithProvider(<TrainerCard onClose={vi.fn()} />);
    expect(await screen.findByText(/could not draw/i)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Download Image' })).toBeDisabled();
  });
  it('can retry PNG encoding without changing the trainer ID', async () => {
    const encode = vi
      .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
      .mockImplementationOnce(() => {
        throw new Error('blocked');
      })
      .mockReturnValue('data:image/png;base64,abc');
    renderWithProvider(<TrainerCard onClose={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'Download Image' });
    const id = screen.getByText(/^ID No\. \d{5}$/).textContent;
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.change(screen.getByLabelText('Trainer Name'), { target: { value: 'Scout' } });
    fireEvent.click(button);
    expect(screen.getByRole('alert')).toHaveTextContent(/PNG could not be created/);
    fireEvent.click(button);
    expect(encode).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText(/^ID No\./)).toHaveTextContent(id!);
  });
  it('never fetches protocol-relative or untrusted sprites', async () => {
    const controller = new AbortController();
    await expect(loadSprite('//other.invalid/image.png', controller.signal)).resolves.toBeNull();
    await expect(
      loadSprite('https://other.invalid/image.png', controller.signal)
    ).resolves.toBeNull();
  });
});
