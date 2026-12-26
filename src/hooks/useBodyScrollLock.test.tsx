import { StrictMode } from 'react';
import { render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { useBodyScrollLock } from './useBodyScrollLock';

function Overlay({ open }: { open: boolean }) {
  useBodyScrollLock(open);
  return null;
}

function overlays(parent: boolean, child: boolean) {
  return (
    <StrictMode>
      <Overlay open={parent} />
      <Overlay open={child} />
    </StrictMode>
  );
}

afterEach(() => {
  document.body.style.overflow = '';
});

it.each(['parent', 'child'])('keeps nested locks when the %s closes first', (first) => {
  document.body.style.overflow = 'scroll';
  const view = render(overlays(true, false));
  view.rerender(overlays(true, true));
  view.rerender(overlays(first !== 'parent', first !== 'child'));
  expect(document.body.style.overflow).toBe('hidden');
  view.unmount();
  expect(document.body.style.overflow).toBe('scroll');
});

it('transfers a lock between overlays in a single commit', () => {
  document.body.style.overflow = 'auto';
  const view = render(overlays(false, true));
  view.rerender(overlays(true, false));
  expect(document.body.style.overflow).toBe('hidden');
  view.rerender(overlays(false, false));
  expect(document.body.style.overflow).toBe('auto');
});
