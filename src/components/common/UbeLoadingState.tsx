import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

export interface UbeLoadingStateProps {
  title?: string;
  subtitle?: string;
  variant?: 'fullscreen' | 'overlay' | 'container' | 'inline';
  className?: string;
}

/**
 * Reusable AICON 2027 Ube Purple Loading Indicator.
 * - overlay    : detached full-viewport portal overlay (z-[9999]) that freezes UI & scroll
 *                until the async operation finishes, then automatically releases.
 * - fullscreen : full-page loading screen (e.g. Circle Workspace boot) that also locks scroll.
 * - inline     : centered loading block inside search modals or small containers.
 */
export const UbeLoadingState: React.FC<UbeLoadingStateProps> = ({
  title = 'Memproses data...',
  subtitle = 'Mohon tunggu sebentar',
  variant = 'inline',
  className = '',
}) => {
  const shouldFreeze = variant === 'overlay' || variant === 'fullscreen';

  useEffect(() => {
    if (!shouldFreeze || typeof document === 'undefined') return;

    const prevOverflow = document.body.style.overflow;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.overflow = 'hidden';
    document.body.style.userSelect = 'none';

    const blockKeyboard = (e: KeyboardEvent) => {
      if (
        e.key === 'Enter' ||
        e.key === ' ' ||
        e.key === 'Tab' ||
        e.key === 'Escape'
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    window.addEventListener('keydown', blockKeyboard, true);

    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener('keydown', blockKeyboard, true);
    };
  }, [shouldFreeze]);

  const spinnerBlock = (
    <div className="flex flex-col items-center justify-center text-center gap-3.5">
      <div className="relative h-12 w-12 flex items-center justify-center" aria-hidden="true">
        <div className="absolute inset-0 rounded-full border-[3.5px] border-[#E8E1EF]" />
        <div className="h-12 w-12 rounded-full border-[3.5px] border-[#8B3FC7] border-t-transparent animate-spin" />
      </div>
      <div className="space-y-1">
        <p className="text-sm font-extrabold text-[#241B2B] font-heading">{title}</p>
        {subtitle && (
          <p className="text-xs text-[#756B7D] max-w-xs mx-auto leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );

  if (variant === 'fullscreen') {
    const content = (
      <div
        role="status"
        aria-live="assertive"
        aria-busy="true"
        onClick={e => {
          e.preventDefault();
          e.stopPropagation();
        }}
        className={`fixed inset-0 z-[9999] bg-[#F8F5FD] flex flex-col items-center justify-center p-6 cursor-wait select-none ${className}`}
      >
        <div className="rounded-2xl border border-[#E8E1EF] bg-white px-9 py-8 shadow-[0_18px_48px_-14px_rgba(84,26,131,0.22)]">
          {spinnerBlock}
        </div>
      </div>
    );
    return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
  }

  if (variant === 'overlay') {
    const content = (
      <div
        role="status"
        aria-live="assertive"
        aria-busy="true"
        onMouseDown={e => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onClick={e => {
          e.preventDefault();
          e.stopPropagation();
        }}
        className={`fixed inset-0 z-[9999] bg-[#241B2B]/35 backdrop-blur-xs flex flex-col items-center justify-center p-6 cursor-wait select-none pointer-events-auto ${className}`}
      >
        <div className="rounded-2xl border border-[#E8E1EF] bg-white px-9 py-7 shadow-[0_20px_50px_-14px_rgba(33,19,51,0.38)] animate-in fade-in zoom-in-95 duration-150">
          {spinnerBlock}
        </div>
      </div>
    );
    return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
  }

  if (variant === 'container') {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className={`absolute inset-0 z-40 bg-[#F8F5FD]/85 backdrop-blur-xs flex flex-col items-center justify-center p-6 cursor-wait select-none ${className}`}
      >
        <div className="rounded-2xl border border-[#E8E1EF] bg-white px-8 py-6 shadow-[0_18px_44px_-14px_rgba(84,26,131,0.22)]">
          {spinnerBlock}
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`py-14 px-4 flex flex-col items-center justify-center ${className}`}
    >
      {spinnerBlock}
    </div>
  );
};

export default UbeLoadingState;
