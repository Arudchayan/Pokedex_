import { useLayoutEffect } from 'react';

let lockCount = 0;
let previousOverflow = '';

/** Each open overlay owns one lock; only the last cleanup restores the page. */
export function useBodyScrollLock(active: boolean) {
  useLayoutEffect(() => {
    if (!active) return;

    if (lockCount === 0) {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    lockCount++;

    return () => {
      lockCount--;
      if (lockCount === 0) document.body.style.overflow = previousOverflow;
    };
  }, [active]);
}
