import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  type: ToastType;
  message: string;
  duration?: number;
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType, duration?: number) => void;
  removeToast: (id: string) => void;
  toasts: ToastItem[];
}

const ToastContext = createContext<ToastContextValue | null>(null);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType = 'info', duration?: number) => {
      const cleanMessage = message.trim();
      if (!cleanMessage) return;

      // Deduplication: prevent adding identical toast if already visible
      setToasts(prev => {
        const isDuplicate = prev.some(t => t.message === cleanMessage && t.type === type);
        if (isDuplicate) {
          return prev; // keep existing without duplicate stacking
        }

        const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
        
        // Auto-dismiss duration according to type:
        // success: 3500ms, info: 4000ms, warning: 5000ms, error: 6000ms
        const autoDuration =
          duration ??
          (type === 'success'
            ? 3500
            : type === 'info'
            ? 4000
            : type === 'warning'
            ? 5000
            : 6000);

        setTimeout(() => {
          removeToast(id);
        }, autoDuration);

        return [...prev, { id, type, message: cleanMessage, duration: autoDuration }];
      });
    },
    [removeToast]
  );

  const contextValue = useMemo(
    () => ({ showToast, removeToast, toasts }),
    [showToast, removeToast, toasts]
  );

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={removeToast} />
    </ToastContext.Provider>
  );
};

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}

export const ToastContainer: React.FC<{
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-[100] flex flex-col gap-3 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
    >
      {toasts.map(toast => {
        // High-contrast solid toast colors inspired by the supplied reference.
        // White foreground is used on dark backgrounds; warning uses dark foreground.
        let borderClass = 'border-[#0B5ED7]';
        let bgClass = 'bg-[#0D6EFD]';
        let textClass = 'text-white';
        let icon = <Info className="h-5 w-5 text-white shrink-0" />;
        let closeClass = 'text-white/90 hover:text-white hover:bg-white/15';

        if (toast.type === 'success') {
          borderClass = 'border-[#146C43]';
          bgClass = 'bg-[#198754]';
          textClass = 'text-white';
          icon = <CheckCircle2 className="h-5 w-5 text-white shrink-0" />;
        } else if (toast.type === 'warning') {
          borderClass = 'border-[#D39E00]';
          bgClass = 'bg-[#FFC107]';
          textClass = 'text-[#212529]';
          icon = <AlertTriangle className="h-5 w-5 text-[#212529] shrink-0" />;
          closeClass = 'text-[#212529]/80 hover:text-[#212529] hover:bg-black/10';
        } else if (toast.type === 'error') {
          borderClass = 'border-[#B02A37]';
          bgClass = 'bg-[#DC3545]';
          textClass = 'text-white';
          icon = <AlertCircle className="h-5 w-5 text-white shrink-0" />;
        }

        return (
          <div
            key={toast.id}
            role={toast.type === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex items-start gap-3 rounded-2xl border p-3.5 sm:p-4 shadow-xl transition-all animate-in fade-in slide-in-from-bottom-2 duration-200 ${bgClass} ${borderClass}`}
          >
            <div className="mt-0.5">{icon}</div>
            <div className={`flex-1 text-sm leading-relaxed font-semibold ${textClass}`}>
              {toast.message}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className={`p-1 rounded-lg transition-colors shrink-0 ${closeClass}`}
              aria-label="Tutup notifikasi"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
