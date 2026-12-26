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
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

function isRoutine(toast: Toast) {
  return (toast.duration ?? 0) > 0 && toast.type !== 'error' && toast.type !== 'warning';
}

export const ToastProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timeoutsRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  useEffect(() => {
    const timers = timeoutsRef.current;
    return () => {
      for (const timeoutId of timers.values()) {
        clearTimeout(timeoutId);
      }
      timers.clear();
    };
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  // Start timers only for committed messages, preserving other alerts' deadlines.
  useEffect(() => {
    const timers = timeoutsRef.current;
    const active = new Set(toasts.map((toast) => toast.id));
    for (const [id, timer] of timers) {
      if (!active.has(id)) {
        clearTimeout(timer);
        timers.delete(id);
      }
    }
    for (const { id, duration } of toasts) {
      if (duration && duration > 0 && !timers.has(id)) {
        timers.set(
          id,
          setTimeout(() => removeToast(id), duration)
        );
      }
    }
  }, [toasts, removeToast]);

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
    <ToastContext.Provider value={{ toasts, addToast, removeToast }}>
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
