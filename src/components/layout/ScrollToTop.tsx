import { useState, useEffect, useRef, type ReactNode } from 'react';

// Reuse the header mark's space so the action cannot cover a card or a team slot.
export default function ScrollToTop({ children }: { children?: ReactNode }) {
  const [isVisible, setIsVisible] = useState(() => window.scrollY > 300);
  const control = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // Focusing a sticky header can scroll the page before Enter reaches the button.
    const toggleVisibility = () => {
      if (document.activeElement !== control.current) setIsVisible(window.scrollY > 300);
    };
    window.addEventListener('scroll', toggleVisibility, { passive: true });
    return () => window.removeEventListener('scroll', toggleVisibility);
  }, []);

  const scrollToTop = () => {
    document.getElementById('main-content')?.focus({ preventScroll: true });
    window.scrollTo({
      top: 0,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  };

  if (!isVisible) return children ?? null;

  return (
    <button
      ref={control}
      onBlur={() => setIsVisible(window.scrollY > 300)}
      type="button"
      onClick={scrollToTop}
      className="guide-to-top"
      title="Scroll to top"
      aria-label="Scroll to top"
    >
      <svg
        aria-hidden="true"
        width="22"
        height="22"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M5 10l7-7m0 0l7 7m-7-7v18"
        />
      </svg>
    </button>
  );
}
