import React from 'react';
import { Toast as ToastType } from '../../context/ToastContext';
import { usePokemonUI } from '../../context/PokemonContext';

interface ToastProps {
  toast: ToastType;
  onRemove: (id: string) => void;
}

const Toast: React.FC<ToastProps> = ({ toast, onRemove }) => {
  const { theme } = usePokemonUI();

  const getStyles = () => {
    switch (toast.type) {
      case 'achievement':
      case 'success':
        return theme === 'dark'
          ? 'bg-green-950 border-green-700 text-green-200'
          : 'bg-green-100 border-green-200 text-green-800';
      case 'error':
        return theme === 'dark'
          ? 'bg-red-950 border-red-700 text-red-200'
          : 'bg-red-100 border-red-200 text-red-800';
      case 'warning':
        return theme === 'dark'
          ? 'bg-yellow-950 border-yellow-700 text-yellow-200'
          : 'bg-yellow-100 border-yellow-200 text-yellow-800';
      case 'info':
      default:
        return theme === 'dark'
          ? 'bg-blue-950 border-blue-700 text-blue-200'
          : 'bg-blue-100 border-blue-200 text-blue-800';
    }
  };

  const getIcon = () => {
    switch (toast.type) {
      case 'achievement':
      case 'success':
        return (
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        );
      case 'error':
        return (
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
        );
      case 'warning':
        return (
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
            />
          </svg>
        );
      case 'info':
      default:
        return (
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
        );
    }
  };

  // Use aria-live="assertive" for errors, "polite" for everything else
  const ariaLive = toast.type === 'error' ? 'assertive' : 'polite';

  return (
    <div
      className={`flex items-center gap-2 pl-3 pr-1 py-1 rounded-xl border cursor-pointer focus-visible:outline-offset-[-3px] ${getStyles()}`}
      onClick={() => onRemove(toast.id)}
      onKeyDown={(e) => e.key === 'Enter' && onRemove(toast.id)}
      role="alert"
      aria-live={ariaLive}
      tabIndex={0}
    >
      <div className="flex-shrink-0">{getIcon()}</div>
      <p className="text-sm font-semibold flex-1 min-w-0 [overflow-wrap:anywhere]">
        {toast.message}
      </p>
      <button
        onClick={(e) => {
          e.stopPropagation();
          onRemove(toast.id);
        }}
        className="flex-shrink-0 p-3 rounded-lg hover:bg-black/10"
        aria-label="Dismiss notification"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M6 18L18 6M6 6l12 12"
          />
        </svg>
      </button>
    </div>
  );
};

export default Toast;
