import React from 'react';
import ReactDOM from 'react-dom';
import { useToast } from '../../context/ToastContext';
import Toast from './Toast';

const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useToast();

  React.useEffect(() => {
    if (!toasts.length) return;
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || event.repeat) return;
      if (document.querySelector('[aria-modal="true"]:not([aria-hidden="true"])')) return;
      const focused = document.activeElement?.closest<HTMLElement>('[data-toast-id]');
      removeToast(focused?.dataset.toastId ?? toasts[toasts.length - 1].id);
    }
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [toasts, removeToast]);

  if (toasts.length === 0) return null;

  return ReactDOM.createPortal(
    <div
      data-inert-exempt
      className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] sm:bottom-[max(1rem,env(safe-area-inset-bottom))] inset-x-4 mx-auto z-notification flex flex-col gap-2 max-w-sm max-h-[45dvh] overflow-y-auto overscroll-contain pointer-events-none"
    >
      {/* Toast wrapper needs pointer-events-auto so clicks work on toasts but pass through container */}
      {toasts.map((toast) => (
        <div key={toast.id} data-toast-id={toast.id} className="pointer-events-auto shrink-0">
          <Toast toast={toast} onRemove={removeToast} />
        </div>
      ))}
    </div>,
    document.body
  );
};

export default ToastContainer;
