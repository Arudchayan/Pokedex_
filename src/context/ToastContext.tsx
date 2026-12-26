import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  ReactNode,
  useEffect,
  useRef,
} from 'react';

export type ToastType = 'success' | 'error' | 'info' | 'warning' | 'achievement';

export interface Toast {
  id: string;
  message: string;
  type: ToastType;
  duration?: number;
}

interface ToastContextType {
  toasts: Toast[];
  addToast: (message: string, type?: ToastType, duration?: number) => void;
  removeToast: (id: string) => void;
  setToastFocused: (toast: Toast, focused: boolean) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

function isRoutine(toast: Toast) {
  return (toast.duration ?? 0) > 0 && toast.type !== 'error' && toast.type !== 'warning';
}

// Routine actions share one notification and its focus, but each gets a new deadline.
export function toastSlot(toast: Toast) {
  return isRoutine(toast) ? 'routine-action' : toast.id;
}

interface Expiry {
  remaining: number;
  started: number;
  timer?: ReturnType<typeof setTimeout>;
}

export const ToastProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timeoutsRef = useRef(new Map<string, Expiry>());
  const focusedSlot = useRef<string | null>(null);

  useEffect(() => {
    const timers = timeoutsRef.current;
    return () => {
      for (const expiry of timers.values()) {
        clearTimeout(expiry.timer);
      }
      timers.clear();
    };
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const start = useCallback(
    (id: string, expiry: Expiry) => {
      expiry.started = performance.now();
      expiry.timer = setTimeout(() => removeToast(id), expiry.remaining);
    },
    [removeToast]
  );

  const setToastFocused = useCallback(
    (toast: Toast, focused: boolean) => {
      focusedSlot.current = focused ? toastSlot(toast) : null;
      const expiry = timeoutsRef.current.get(toast.id);
      if (!expiry) return;
      if (focused && expiry.timer !== undefined) {
        clearTimeout(expiry.timer);
        expiry.timer = undefined;
        expiry.remaining -= performance.now() - expiry.started;
      } else if (!focused && expiry.timer === undefined) {
        start(toast.id, expiry);
      }
    },
    [start]
  );

  // Start timers only for committed messages, preserving other alerts' deadlines.
  useEffect(() => {
    const timers = timeoutsRef.current;
    const active = new Set(toasts.map((toast) => toast.id));
    for (const [id, expiry] of timers) {
      if (!active.has(id)) {
        clearTimeout(expiry.timer);
        timers.delete(id);
      }
    }
    if (!toasts.some((toast) => toastSlot(toast) === focusedSlot.current)) {
      focusedSlot.current = null;
    }
    for (const toast of toasts) {
      const { id, duration } = toast;
      if (duration && duration > 0 && !timers.has(id)) {
        const expiry = { remaining: duration, started: 0 };
        timers.set(id, expiry);
        if (toastSlot(toast) !== focusedSlot.current) start(id, expiry);
      }
    }
  }, [toasts, start]);

  const addToast = useCallback(
    (message: string, type: ToastType = 'info', duration: number = 3000) => {
      const id = Math.random().toString(36).substring(2, 9);
      const next: Toast = { id, message, type, duration };
      setToasts((prev) => {
        if (!isRoutine(next)) return [...prev, next];
        const current = prev.find(isRoutine);
        // Unlocks are also recorded in Achievements. Keep direct action feedback visible.
        if (type === 'achievement' && current && current.type !== 'achievement') return prev;
        return [...prev.filter((toast) => toast !== current), next];
      });
    },
    []
  );

  return (
    <ToastContext.Provider value={{ toasts, addToast, removeToast, setToastFocused }}>
      {children}
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};
