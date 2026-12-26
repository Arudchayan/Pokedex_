import { render, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ScrollToTop from './ScrollToTop';

describe('ScrollToTop', () => {
  beforeEach(() => {
    // Reset window scroll
    window.scrollY = 0;
    // Mock scrollTo
    window.scrollTo = vi.fn();
  });

  it('is hidden initially', () => {
    const { queryByRole, getByText } = render(<ScrollToTop>Logo</ScrollToTop>);
    expect(getByText('Logo')).toBeVisible();
    expect(queryByRole('button')).toBeNull();
  });

  it('handles an already scrolled page and sends focus to the main content', () => {
    window.scrollY = 450;
    const { getByRole, queryByText } = render(
      <>
        <ScrollToTop>Logo</ScrollToTop>
        <main id="main-content" tabIndex={-1} />
      </>
    );
    expect(queryByText('Logo')).toBeNull();
    fireEvent.click(getByRole('button', { name: 'Scroll to top' }));
    expect(getByRole('main')).toHaveFocus();
  });

  it('becomes visible after scrolling down', () => {
    const { queryByRole } = render(<ScrollToTop />);

    act(() => {
      window.scrollY = 400;
      window.dispatchEvent(new Event('scroll'));
    });

    const button = queryByRole('button');
    expect(button).not.toBeNull();
  });

  it('retains focus if entering the sticky header moves the page above the threshold', () => {
    window.scrollY = 520;
    const { getByRole, queryByRole } = render(<ScrollToTop />);
    const control = getByRole('button');
    control.focus();
    window.scrollY = 162;
    fireEvent.scroll(window);
    expect(control).toHaveFocus();
    act(() => control.blur());
    expect(queryByRole('button')).toBeNull();
  });

  it('scrolls to top when clicked', () => {
    const { queryByRole } = render(<ScrollToTop />);

    act(() => {
      window.scrollY = 400;
      window.dispatchEvent(new Event('scroll'));
    });

    const button = queryByRole('button');
    if (button) {
      fireEvent.click(button);
      expect(window.scrollTo).toHaveBeenCalledWith({
        top: 0,
        behavior: 'smooth',
      });
    } else {
      throw new Error('Button should be visible');
    }
  });

  it('hides when scrolling back up', () => {
    const { queryByRole } = render(<ScrollToTop />);

    act(() => {
      window.scrollY = 400;
      window.dispatchEvent(new Event('scroll'));
    });
    expect(queryByRole('button')).not.toBeNull();

    act(() => {
      window.scrollY = 100;
      window.dispatchEvent(new Event('scroll'));
    });
    expect(queryByRole('button')).toBeNull();
  });
});
