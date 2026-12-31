// src/components/common/ToastViewport.tsx
// Global responsive full-width floating Toast bar (solid white, zero transparency)
// using the uniform white + neutral slate + Ube purple (#5B3E82) palette.

import React, { useEffect, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastItem } from '../../context/ToastContext';

interface ToastCardProps {
  toast: ToastItem;
  onDismiss: (id: string) => void;
}

const ToastCard: React.FC<ToastCardProps> = ({ toast, onDismiss }) => {
  const [entered, setEntered] = useState(false);
  const [progressStarted, setProgressStarted] = useState(false);

  useEffect(() => {
    const raf1 = window.requestAnimationFrame(() => {
      setEntered(true);
      window.requestAnimationFrame(() => {
        setProgressStarted(true);
      });
    });
    return () => window.cancelAnimationFrame(raf1);
  }, []);

  const isSuccess = toast.variant === 'success';
  const isInfo = toast.variant === 'info';
  const isWarning = toast.variant === 'warning';

  const cardBorderCls = isWarning
    ? 'border-amber-200'
    : toast.variant === 'error'
      ? 'border-rose-200'
      : 'border-[#D6C9E8]';

  const iconWrapperCls = isWarning
    ? 'bg-amber-50 text-amber-700'
    : toast.variant === 'error'
      ? 'bg-rose-50 text-rose-600'
      : 'bg-[#F3EFF8] text-[#5B3E82]';

  const progressBarCls = isWarning
    ? 'bg-amber-500'
    : toast.variant === 'error'
      ? 'bg-rose-500'
      : 'bg-[#5B3E82]';

  const Icon = isSuccess
    ? CheckCircle2
    : isInfo
      ? Info
      : isWarning
        ? AlertTriangle
        : AlertCircle;

  const motionCls = toast.isExiting
    ? 'translate-y-4 scale-x-100 opacity-0 duration-200 ease-in'
    : entered
      ? 'translate-y-0 scale-x-100 opacity-100 duration-250 ease-out'
      : 'translate-y-6 scale-x-95 opacity-0 duration-250 ease-out';

  return (
    <div
      role={toast.variant === 'error' ? 'alert' : 'status'}
      aria-live={toast.variant === 'error' ? 'assertive' : 'polite'}
      className={`pointer-events-auto relative overflow-hidden w-full rounded-xl bg-white shadow-[0_10px_30px_rgba(30,20,60,0.14)] border px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 origin-center transition-all ${cardBorderCls} ${motionCls}`}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div
          className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 ${iconWrapperCls}`}
          aria-hidden="true"
        >
          <Icon className="h-4 w-4" />
        </div>

        <div className="flex-1 min-w-0 text-left text-xs sm:text-sm font-medium text-slate-800 leading-snug line-clamp-2 md:line-clamp-none break-words">
          {toast.message}
        </div>
      </div>

      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Tutup notifikasi"
        className="shrink-0 p-1 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
      >
        <X className="h-4 w-4" />
      </button>

      {/* Shrinking full-width progress bar */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-1 w-full bg-slate-100"
      >
        <div
          className={`h-full ${progressBarCls}`}
          style={{
            width: progressStarted && !toast.isExiting ? '0%' : '100%',
            transitionProperty: 'width',
            transitionDuration: `${toast.duration}ms`,
            transitionTimingFunction: 'linear'
          }}
        />
      </div>
    </div>
  );
};

export const ToastViewport: React.FC<{
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      data-toast-viewport="true"
      className="fixed bottom-20 left-3 right-3 mb-[env(safe-area-inset-bottom)] md:mb-0 md:bottom-4 md:left-6 md:right-6 z-[9999] pointer-events-none flex flex-col gap-2"
    >
      {toasts.map(toast => (
        <ToastCard key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
};
