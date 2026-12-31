// src/context/ToastContext.tsx
// Global Toast state & queue manager (max 3 active toasts, 4000ms default auto-dismiss,
// clean timer teardown, and smooth enter/exit lifecycle).

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { ToastViewport } from '../components/common/ToastViewport';

export type ToastVariant = 'success' | 'info' | 'warning' | 'error';
export type ToastType = ToastVariant;

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  /** Alias retained for backward compatibility with existing ToastType callers */
  type: ToastVariant;
  message: string;
  duration: number;
  isExiting: boolean;
}

interface ToastContextValue {
  showToast: (message: string, variant?: ToastVariant, duration?: number) => void;
  removeToast: (id: string) => void;
  toasts: ToastItem[];
}

const MAX_ACTIVE_TOASTS = 3;
const DEFAULT_DURATION_MS = 4000;
const EXIT_ANIMATION_MS = 200;

const ToastContext = createContext<ToastContextValue | null>(null);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const dismissTimersRef = useRef<Map<string, number>>(new Map());
  const exitTimersRef = useRef<Map<string, number>>(new Map());

  const clearTimersForId = useCallback((id: string) => {
    const dismissTimer = dismissTimersRef.current.get(id);
    if (dismissTimer !== undefined) {
      window.clearTimeout(dismissTimer);
      dismissTimersRef.current.delete(id);
    }
    const exitTimer = exitTimersRef.current.get(id);
    if (exitTimer !== undefined) {
      window.clearTimeout(exitTimer);
      exitTimersRef.current.delete(id);
    }
  }, []);

  // Clean up all active timers on unmount
  useEffect(() => {
    return () => {
      dismissTimersRef.current.forEach(timerId => window.clearTimeout(timerId));
      dismissTimersRef.current.clear();
      exitTimersRef.current.forEach(timerId => window.clearTimeout(timerId));
      exitTimersRef.current.clear();
    };
  }, []);

  const removeToast = useCallback(
    (id: string) => {
      const existingDismiss = dismissTimersRef.current.get(id);
      if (existingDismiss !== undefined) {
        window.clearTimeout(existingDismiss);
        dismissTimersRef.current.delete(id);
      }
      if (exitTimersRef.current.has(id)) {
        return;
      }

      setToasts(prev =>
        prev.map(t => (t.id === id ? { ...t, isExiting: true } : t))
      );

      const exitTimer = window.setTimeout(() => {
        exitTimersRef.current.delete(id);
        setToasts(prev => prev.filter(t => t.id !== id));
      }, EXIT_ANIMATION_MS);

      exitTimersRef.current.set(id, exitTimer);
    },
    []
  );

  const showToast = useCallback(
    (message: string, variant: ToastVariant = 'success', duration?: number) => {
      const cleanMessage = String(message || '').trim();
      if (!cleanMessage) return;

      const resolvedDuration =
        typeof duration === 'number' && Number.isFinite(duration) && duration > 0
          ? duration
          : DEFAULT_DURATION_MS;

      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      setToasts(prev => {
        // Deduplicate identical visible toast
        if (prev.some(t => !t.isExiting && t.message === cleanMessage && t.variant === variant)) {
          return prev;
        }

        const nextItem: ToastItem = {
          id,
          variant,
          type: variant,
          message: cleanMessage,
          duration: resolvedDuration,
          isExiting: false
        };

        const nextList = [...prev, nextItem];
        if (nextList.length > MAX_ACTIVE_TOASTS) {
          const overflowCount = nextList.length - MAX_ACTIVE_TOASTS;
          const evicted = nextList.slice(0, overflowCount);
          evicted.forEach(item => clearTimersForId(item.id));
          return nextList.slice(overflowCount);
        }
        return nextList;
      });

      const dismissTimer = window.setTimeout(() => {
        dismissTimersRef.current.delete(id);
        removeToast(id);
      }, resolvedDuration);

      dismissTimersRef.current.set(id, dismissTimer);
    },
    [clearTimersForId, removeToast]
  );

  const contextValue = useMemo(
    () => ({ showToast, removeToast, toasts }),
    [showToast, removeToast, toasts]
  );

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={removeToast} />
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}
