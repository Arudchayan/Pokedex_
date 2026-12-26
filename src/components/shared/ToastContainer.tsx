import React from 'react';
import ReactDOM from 'react-dom';
import { toastSlot, useToast } from '../../context/ToastContext';
import Toast from './Toast';

function modalOpen() {
  return document.querySelector('[aria-modal="true"]:not([aria-hidden="true"]), dialog[open]');
}

function focusedToastId() {
  return document.activeElement?.closest<HTMLElement>('[data-toast-id]')?.dataset.toastId;
}

const ToastContainer: React.FC = () => {
  const { toasts, removeToast, setToastFocused } = useToast();
  const previous = React.useRef<HTMLElement | null>(null);

  const dismiss = React.useCallback(
    (id: string, restoreFocus: boolean) => {
      const target = previous.current;
      if (
        restoreFocus &&
        focusedToastId() === id &&
        !modalOpen() &&
        target?.isConnected &&
        !target.closest(
          '[hidden], [inert], [aria-hidden="true"], [aria-disabled="true"], :disabled'
        )
      ) {
        target.focus({ preventScroll: true });
      }
      removeToast(id);
    },
    [removeToast]
  );

  React.useEffect(() => {
    if (!toasts.length) return;
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || event.repeat) return;
      if (modalOpen()) return;
      dismiss(focusedToastId() ?? toasts[toasts.length - 1].id, true);
    }
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [toasts, dismiss]);

  if (toasts.length === 0) return null;

  return ReactDOM.createPortal(
    <div
      data-inert-exempt
      className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] sm:bottom-[max(1rem,env(safe-area-inset-bottom))] inset-x-4 mx-auto z-notification flex flex-col gap-2 max-w-sm max-h-[45dvh] overflow-y-auto overscroll-contain pointer-events-none"
      onFocus={(event) => {
        // Another alert in this stack may expire before the focused alert is dismissed.
        const from = event.relatedTarget;
        if (from instanceof Node && event.currentTarget.contains(from)) return;
        previous.current = from instanceof HTMLElement ? from : null;
      }}
      onBlur={(event) => {
        const to = event.relatedTarget;
        if (!(to instanceof Node && event.currentTarget.contains(to))) previous.current = null;
      }}
    >
      {/* Toast wrapper needs pointer-events-auto so clicks work on toasts but pass through container */}
      {toasts.map((toast) => (
        <div
          key={toastSlot(toast)}
          data-toast-id={toast.id}
          className="pointer-events-auto shrink-0"
          onFocus={(event) => {
            const from = event.relatedTarget;
            if (from instanceof Node && event.currentTarget.contains(from)) return;
            setToastFocused(toast, true);
          }}
          onBlur={(event) => {
            const to = event.relatedTarget;
            if (to instanceof Node && event.currentTarget.contains(to)) return;
            setToastFocused(toast, false);
          }}
        >
          <Toast toast={toast} onRemove={dismiss} />
        </div>
      ))}
    </div>,
    document.body
  );
};

export default ToastContainer;
